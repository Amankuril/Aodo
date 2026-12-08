import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ChipRail from "../components/ChipRail";
import { Animated, Easing, PanResponder } from "react-native";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Linking,
  Share,
  useWindowDimensions
} from "react-native";
import MapView, { Circle, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Check,
  Phone,
  MessageCircle,
  Star,
  MapPin,
  Package,
  Car,
  Wrench,
  UtensilsCrossed,
  ShoppingBasket,
  ChevronRight,
  HelpCircle,
  XCircle,
  Navigation,
  Share2,
  LayoutGrid,
  Clock,
  Receipt,
  Wallet,
  Hash,
  Info,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  ArrowRight,
  Calendar,
  Route,
  CheckCircle2
} from "lucide-react-native";
import LinearGradient from "react-native-linear-gradient";
import { useTheme, useThemedStyles, useVertical, radius, shadow } from "../theme";
import { goToTab } from "../navigation/ref";
import { useActiveService } from "../navigation/activeService";
import { useBottomSpace } from "../utils/safeArea";
import AppRefreshControl from "../components/AppRefreshControl";
import { usePullRefresh } from "../hooks/usePullRefresh";
import Press from "../components/Pressable";
import NetImage from "../components/NetImage";
import LiveMap, { decodePolyline } from "../components/LiveMap";
import { DriverMarker, LabelPin } from "../components/RidesHome";
import { useMapStyle } from "../theme/mapStyle";
import { useRideMap } from "../hooks/useRideMap";
import { ScreenHeader, GoldButton } from "../components/Common";
import PageHeader from "../components/PageHeader";
import {
  Skeleton,
  EmptyState,
  ErrorState,
  useDialog,
  useToast
} from "../components/Kit";
import { Section, paymentLabel } from "../components/Checkout";
import { orderRoute, getMenu } from "../api/commerce";
import { useAsync } from "../hooks/useAsync";
import { shareRide, listCancelReasons } from "../api/taxi";
import CancelReasonSheet from "../components/CancelReasonSheet";
import { useRideChatUnread } from "../hooks/useRideChatUnread";
import { join as joinRoom, on as onRealtime } from "../api/realtime";
import { haptic } from "../utils/haptics";
import { formatAddress } from "../navigation/AddressContext";
import {
  useOrders,
  STAGES,
  isFinished,
  canCancel
} from "../navigation/OrdersContext";
import { useCart, lineId } from "../navigation/CartContext";
import { useWallet } from "../navigation/WalletContext";
const TYPE_ICON = {
  food: UtensilsCrossed,
  grocery: ShoppingBasket,
  service: Wrench,
  ride: Car
};
const when = (ts) => new Date(ts).toLocaleString("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit"
});
const statusColor = (o, colors) => o.status === "cancelled" ? colors.danger : o.status === "completed" ? colors.green : colors.primary;
const statusText = (o) => o.status === "cancelled" ? "Cancelled" : o.status === "completed" ? STAGES[o.type][STAGES[o.type].length - 1] : STAGES[o.type][o.stage] ?? STAGES[o.type][0];
const nounOf = (o) => o.type === "ride" ? "ride" : o.type === "service" ? "booking" : "order";
const cashLabel = (o) => o.payment === "cod" && (o.status === "completed" || o.type === "ride" || o.type === "service") ? "Cash" : paymentLabel(o.payment);
const payStatus = (o) => {
  if (o.paid) return "Paid";
  if (o.status === "cancelled") return "Not charged";
  if (o.status === "completed") return "Paid in cash";
  return o.type === "ride" || o.type === "service" ? "Pay in cash" : "Pay on delivery";
};
const KIND_LABEL = { food: "Food", grocery: "Dailyneeds", service: "Service", ride: "Ride" };
const itemCount = (o) => (o.items ?? []).reduce((n, i) => n + (Number(i.qty) || 0), 0);
function ItemThumb({ uri, type, style }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const Icon = type === "food" ? UtensilsCrossed : ShoppingBasket;
  return uri ? /* @__PURE__ */ React.createElement(NetImage, { uri, style }) : /* @__PURE__ */ React.createElement(View, { style: [style, s.thumbNone] }, /* @__PURE__ */ React.createElement(Icon, { size: 18, color: colors.primary }));
}
function OrderCard({ o }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const Icon = TYPE_ICON[o.type] ?? Package;
  const tone = statusColor(o, colors);
  const items = o.items ?? [];
  const done = isFinished(o);
  const n = itemCount(o);
  const shown = items.slice(0, 3);
  return /* @__PURE__ */ React.createElement(
    Press,
    {
      style: s.oCard,
      accessibilityRole: "button",
      accessibilityLabel: `${o.title}, ${statusText(o)}, ${o.bill.total} rupees`,
      onPress: () => nav.navigate(done ? "OrderDetail" : "OrderTracking", {
        id: o.id,
        type: o.type
      })
    },
    /* @__PURE__ */ React.createElement(View, { style: s.oHead }, /* @__PURE__ */ React.createElement(View, { style: s.oKind }, /* @__PURE__ */ React.createElement(Icon, { size: 12, color: colors.textSecondary }), /* @__PURE__ */ React.createElement(Text, { style: s.oKindText }, KIND_LABEL[o.type] ?? "Order")), /* @__PURE__ */ React.createElement(View, { style: [s.oPill, { backgroundColor: tone + "1A" }] }, /* @__PURE__ */ React.createElement(View, { style: [s.oPillDot, { backgroundColor: tone }] }), /* @__PURE__ */ React.createElement(Text, { style: [s.oPillText, { color: tone }], numberOfLines: 1 }, statusText(o)))),
    /* @__PURE__ */ React.createElement(View, { style: s.oTop }, o.type === "ride" || shown.length === 0 ? /* @__PURE__ */ React.createElement(View, { style: [s.oThumb, s.oThumbIcon] }, /* @__PURE__ */ React.createElement(Icon, { size: 22, color: colors.primary })) : /* @__PURE__ */ React.createElement(View, { style: s.oStack }, shown.map((i, idx) => /* @__PURE__ */ React.createElement(ItemThumb, { key: i.id, uri: i.image, type: o.type, style: [s.oThumb, idx > 0 && { marginLeft: -18 }, { zIndex: 5 - idx }] })), items.length > shown.length ? /* @__PURE__ */ React.createElement(View, { style: [s.oThumb, s.oMore, { marginLeft: -18 }] }, /* @__PURE__ */ React.createElement(Text, { style: s.oMoreText }, `+${items.length - shown.length}`)) : null), /* @__PURE__ */ React.createElement(View, { style: s.oMid }, /* @__PURE__ */ React.createElement(Text, { style: s.oTitle, numberOfLines: 1 }, o.title), /* @__PURE__ */ React.createElement(Text, { style: s.oItems, numberOfLines: 2 }, o.type === "ride" ? `To ${o.extra?.drop ?? "your drop point"}` : items.map((i) => `${i.qty}\xD7 ${i.name}`).join(", ")))),
    /* @__PURE__ */ React.createElement(View, { style: s.oDivider }),
    /* @__PURE__ */ React.createElement(View, { style: s.oBottom }, /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, /* @__PURE__ */ React.createElement(Text, { style: s.oWhen }, when(o.createdAt)), /* @__PURE__ */ React.createElement(Text, { style: s.oTotal }, "\u20B9", o.bill.total, n > 0 ? /* @__PURE__ */ React.createElement(Text, { style: s.oWhen }, `  \xB7  ${n} ${n === 1 ? "item" : "items"}`) : null)), /* @__PURE__ */ React.createElement(View, { style: [s.oCta, !done && { backgroundColor: colors.primary }] }, /* @__PURE__ */ React.createElement(Text, { style: [s.oCtaText, !done && { color: colors.onPrimary }] }, done ? "View details" : "Track order"), /* @__PURE__ */ React.createElement(ChevronRight, { size: 14, color: done ? colors.primary : colors.onPrimary })))
  );
}
const shortPlace = (a) => {
  const parts = String(a || "").split(",").map((x) => x.trim()).filter(Boolean);
  return parts.find((x) => /[A-Za-z]{3,}/.test(x)) || parts[0] || "";
};
function RideRow({ o }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const tone = statusColor(o, colors);
  return /* @__PURE__ */ React.createElement(
    Press,
    {
      style: s.rideRow,
      accessibilityLabel: `${o.title}, ${statusText(o)}, ${o.bill.total} rupees`,
      onPress: () => nav.navigate(isFinished(o) ? "OrderDetail" : "OrderTracking", { id: o.id, type: o.type })
    },
    /* @__PURE__ */ React.createElement(View, { style: s.rideImg }, o.vehicleImage ? /* @__PURE__ */ React.createElement(NetImage, { uri: o.vehicleImage, resizeMode: "contain", style: { width: 64, height: 42, backgroundColor: "transparent" } }) : /* @__PURE__ */ React.createElement(Car, { size: 26, color: colors.textSecondary })),
    /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, /* @__PURE__ */ React.createElement(Text, { style: s.rideWhen }, when(o.createdAt)), /* @__PURE__ */ React.createElement(Text, { style: s.rideRoute, numberOfLines: 2 }, shortPlace(o.extra?.pickup) || "Pickup", " \u2192 ", shortPlace(o.extra?.drop) || "Drop")),
    /* @__PURE__ */ React.createElement(View, { style: { alignItems: "flex-end", gap: 4 } }, /* @__PURE__ */ React.createElement(Text, { style: s.rideFare }, "\u20B9", o.bill.total), /* @__PURE__ */ React.createElement(Text, { style: [s.rideStatus, { color: tone }] }, statusText(o)))
  );
}
const RIDE_FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "active", label: "Active", test: (o) => o.status === "active" },
  { id: "completed", label: "Completed", test: (o) => o.status === "completed" },
  { id: "cancelled", label: "Cancelled", test: (o) => o.status === "cancelled" }
];
const KIND_FILTERS = [
  { id: "all", label: "All", icon: LayoutGrid, test: () => true },
  { id: "food", label: "Food", icon: UtensilsCrossed, test: (o) => o.type === "food" },
  { id: "grocery", label: "Dailyneeds", icon: ShoppingBasket, test: (o) => o.type === "grocery" }
];
const STATUS_FILTERS = [
  { id: "all", label: "All status", icon: Receipt, test: () => true },
  { id: "active", label: "Active", icon: Clock, test: (o) => o.status === "active" },
  { id: "completed", label: "Completed", icon: Check, test: (o) => o.status === "completed" },
  { id: "cancelled", label: "Cancelled", icon: XCircle, test: (o) => o.status === "cancelled" }
];
function FilterChip({ f, on, count, onPress, solid }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const Icon = f.icon;
  const ink = on ? colors.onPrimary : colors.textSecondary;
  return /* @__PURE__ */ React.createElement(
    Press,
    {
      onPress,
      accessibilityRole: "button",
      accessibilityState: { selected: on },
      accessibilityLabel: `${f.label}, ${count}`,
      style: [s.fChip, solid && s.fChipSm, on && s.fChipOn]
    },
    Icon ? /* @__PURE__ */ React.createElement(Icon, { size: 14, color: ink }) : null,
    /* @__PURE__ */ React.createElement(Text, { style: [s.fChipText, on && { color: colors.onPrimary }] }, f.label),
    /* @__PURE__ */ React.createElement(View, { style: [s.fCount, on && s.fCountOn] }, /* @__PURE__ */ React.createElement(Text, { style: [s.fCountText, on && { color: colors.onPrimary }] }, count))
  );
}
export function OrdersList({ only }) {
  const { tabTop } = useBottomSpace();
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { orders, loading, loaded, error, refresh } = useOrders();
  const nav = useNavigation();
  const pull = usePullRefresh(() => [refresh()]);
  const service = useActiveService();
  const kind = service === "grocery" ? "grocery" : service === "food" ? "food" : "all";
  const [status, setStatus] = useState("all");
  const [rideTab, setRideTab] = useState("all");
  const rides = only === "ride";
  const rideTest = RIDE_FILTERS.find((f) => f.id === rideTab).test;
  const kindTest = KIND_FILTERS.find((f) => f.id === kind).test;
  const statusTest = STATUS_FILTERS.find((f) => f.id === status).test;
  const pool = orders.filter((o) => !only || o.type === only);
  const ofKind = pool.filter(kindTest);
  const list = rides ? orders.filter((o) => o.type === "ride" && rideTest(o)) : ofKind.filter(statusTest);
  return /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, rides ? /* @__PURE__ */ React.createElement(View, { style: s.tabs }, RIDE_FILTERS.map((f) => /* @__PURE__ */ React.createElement(
    Press,
    {
      key: f.id,
      onPress: () => setRideTab(f.id),
      accessibilityRole: "button",
      accessibilityState: { selected: rideTab === f.id },
      style: [s.tabBtn, rideTab === f.id && s.tabOn]
    },
    /* @__PURE__ */ React.createElement(Text, { style: [s.tabText, rideTab === f.id && { color: colors.onPrimary }] }, f.label)
  ))) : /* @__PURE__ */ React.createElement(View, { style: s.filters }, /* @__PURE__ */ React.createElement(ChipRail, { activeKey: status, hintKey: "orders-status", contentContainerStyle: s.filterRow }, STATUS_FILTERS.map((f) => /* @__PURE__ */ React.createElement(FilterChip, { key: f.id, f, solid: true, on: status === f.id, count: ofKind.filter(f.test).length, onPress: () => setStatus(f.id) })))), /* @__PURE__ */ React.createElement(
    ScrollView,
    {
      refreshControl: /* @__PURE__ */ React.createElement(AppRefreshControl, { refreshing: pull.refreshing, onRefresh: pull.onRefresh }),
      showsVerticalScrollIndicator: false,
      contentContainerStyle: { paddingBottom: tabTop + 56 }
    },
    loading && !loaded && orders.length === 0 ? /* @__PURE__ */ React.createElement(
      View,
      {
        accessibilityLabel: "Loading your orders",
        style: { gap: 10, marginTop: 10 }
      },
      [0, 1, 2].map((i) => /* @__PURE__ */ React.createElement(Skeleton, { key: i, height: 84 }))
    ) : error && orders.length === 0 ? /* @__PURE__ */ React.createElement(
      ErrorState,
      {
        title: "Could not load your orders",
        body: error,
        onAction: refresh
      }
    ) : list.length === 0 ? /* @__PURE__ */ React.createElement(View, { style: s.empty }, /* @__PURE__ */ React.createElement(View, { style: s.emptyHalo }, /* @__PURE__ */ React.createElement(Package, { size: 44, color: colors.primary })), /* @__PURE__ */ React.createElement(Text, { style: s.h }, rides ? rideTab === "all" ? "No rides yet" : `No ${rideTab} rides` : status === "all" ? `No ${kind === "all" ? "" : KIND_FILTERS.find((f) => f.id === kind).label + " "}orders yet`.replace(/\s+/g, " ") : `No ${STATUS_FILTERS.find((f) => f.id === status).label.toLowerCase()} ${kind === "all" ? "" : KIND_FILTERS.find((f) => f.id === kind).label + " "}orders`.replace(/\s+/g, " ")), /* @__PURE__ */ React.createElement(Text, { style: s.muted }, rides ? "Your rides show up here." : "Your orders and bookings show up here."), /* @__PURE__ */ React.createElement(
      GoldButton,
      {
        title: rides ? "Book a ride" : "Order Now",
        onPress: () => rides ? nav.navigate("Taxi") : nav.navigate("Food"),
        style: { alignSelf: "stretch", marginTop: 20 }
      }
    )) : list.map((o) => rides ? /* @__PURE__ */ React.createElement(RideRow, { key: `${o.type}-${o.id}`, o }) : /* @__PURE__ */ React.createElement(OrderCard, { key: `${o.type}-${o.id}`, o }))
  ));
}
function useLiveRoute(o) {
  const { live: socketLive } = useOrders();
  const [r, setR] = useState({ rider: null, polyline: "", eta: null });
  const live = !!o && o.status === "active" && (o.type === "food" || o.type === "grocery") && !!o.partner;
  const id = o?.id;
  const vertical = o?.vertical;
  const focused = useIsFocused();
  useEffect(() => {
    if (!live || !focused) return void 0;
    let alive = true;
    const pull = async () => {
      try {
        const d = await orderRoute(vertical, id);
        if (alive) {
          setR({
            rider: d?.origin || null,
            polyline: d?.polyline || "",
            eta: d?.durationMins ? Math.round(d.durationMins) : null
          });
        }
      } catch (_) {
      }
    };
    pull();
    const t = setInterval(pull, socketLive ? 3e4 : 1e4);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [live, id, vertical, focused, socketLive]);
  useEffect(() => {
    if (!live || !focused) return void 0;
    const leave = joinRoom("order", id);
    const off = onRealtime("location-update", (p) => {
      if (String(p?.orderMongoId || p?.orderId) !== String(id)) return;
      const lat = Number(p.lat);
      const lng = Number(p.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) setR((cur) => ({ ...cur, rider: { lat, lng } }));
    });
    return () => {
      off();
      leave();
    };
  }, [live, id, focused]);
  return useMemo(() => r, [r]);
}
function useRideDriver(o) {
  const [loc, setLoc] = useState(null);
  const active = !!o && o.type === "ride" && o.status === "active";
  const id = o?.id;
  const focused = useIsFocused();
  useEffect(() => {
    if (!active || !focused) return void 0;
    const leave = joinRoom("ride", id);
    const off = onRealtime("ride:driver-location:updated", (p) => {
      if (String(p?.rideId) !== String(id)) return;
      const c = Array.isArray(p.coordinates) ? p.coordinates : p.coordinates?.coordinates;
      const lng = Number(c?.[0]);
      const lat = Number(c?.[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) setLoc({ lat, lng });
    });
    return () => {
      off();
      leave();
    };
  }, [active, id, focused]);
  return loc;
}
function Timeline({ o }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const steps = STAGES[o.type];
  const stage = o.status === "completed" ? steps.length : o.stage;
  return /* @__PURE__ */ React.createElement(View, { style: s.panel }, steps.map((label, i) => {
    const done = i <= stage || o.status === "completed";
    const last = i === steps.length - 1;
    const now = o.status === "active" && i === stage;
    return /* @__PURE__ */ React.createElement(View, { key: label, style: { flexDirection: "row" } }, /* @__PURE__ */ React.createElement(View, { style: { alignItems: "center", width: 28 } }, /* @__PURE__ */ React.createElement(View, { style: [s.dot, done && s.dotOn, now && s.dotNow] }, done && /* @__PURE__ */ React.createElement(Check, { size: 12, color: colors.onPrimary, strokeWidth: 3 })), !last && /* @__PURE__ */ React.createElement(View, { style: [s.bar, i < stage && s.barOn] })), /* @__PURE__ */ React.createElement(
      Text,
      {
        style: [
          s.stepLabel,
          done && { color: colors.text, fontWeight: "600" },
          now && { color: colors.primary, fontWeight: "700" }
        ]
      },
      label
    ));
  }));
}
function PartnerCard({ o }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const role = o.type === "ride" ? "Your driver" : o.type === "service" ? "Your professional" : "Delivery partner";
  const name = o.partner.name || "Partner";
  return /* @__PURE__ */ React.createElement(View, { style: s.partner }, /* @__PURE__ */ React.createElement(View, { style: s.avatar }, /* @__PURE__ */ React.createElement(Text, { style: s.avatarText }, name.slice(0, 1))), /* @__PURE__ */ React.createElement(View, { style: { flex: 1, marginLeft: 12 } }, /* @__PURE__ */ React.createElement(Text, { style: s.muted }, role), /* @__PURE__ */ React.createElement(Text, { style: s.name }, name), !!o.partner.vehicle && /* @__PURE__ */ React.createElement(View, { style: { flexDirection: "row", alignItems: "center", gap: 4 } }, !!o.partner.rating && /* @__PURE__ */ React.createElement(Star, { size: 11, color: colors.gold, fill: colors.gold }), /* @__PURE__ */ React.createElement(Text, { style: s.muted, numberOfLines: 2 }, o.partner.rating ? `${o.partner.rating} \u2022 ` : "", o.partner.vehicle))), !!o.vehicleImage && /* @__PURE__ */ React.createElement(
    NetImage,
    {
      uri: o.vehicleImage,
      resizeMode: "contain",
      style: { width: 72, height: 48, marginRight: 8, backgroundColor: "transparent" }
    }
  ), !!o.partner.phone && /* @__PURE__ */ React.createElement(
    Press,
    {
      onPress: () => Linking.openURL(`tel:${o.partner.phone}`),
      style: s.call
    },
    /* @__PURE__ */ React.createElement(Phone, { size: 18, color: colors.onPrimary })
  ));
}
function RideDriverCard({ o, onCancel, cancelling }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const toast = useToast();
  const [sharing, setSharing] = useState(false);
  const shareRideLink = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const { url } = await shareRide(o.id);
      await Share.share({ message: `Follow my ride live: ${url}` });
    } catch (e) {
      toast.show(e?.message || "Could not make the link. Please try again.");
    } finally {
      setSharing(false);
    }
  };
  const p = o.partner;
  const name = p?.name || "Your driver";
  const [vehicleText, plate] = String(p?.vehicle || "").split(" \xB7 ");
  return /* @__PURE__ */ React.createElement(View, { style: s.driverCard }, /* @__PURE__ */ React.createElement(View, { style: s.driverTop }, /* @__PURE__ */ React.createElement(View, { style: s.driverAvatar }, /* @__PURE__ */ React.createElement(Text, { style: s.driverAvatarText }, name.slice(0, 1).toUpperCase())), /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, /* @__PURE__ */ React.createElement(Text, { style: s.driverName, numberOfLines: 1 }, name), p?.rating ? /* @__PURE__ */ React.createElement(View, { style: s.driverRate }, /* @__PURE__ */ React.createElement(Star, { size: 13, color: colors.gold, fill: colors.gold }), /* @__PURE__ */ React.createElement(Text, { style: s.driverRateText }, Number(p.rating).toFixed(1))) : null), o.vehicleImage ? /* @__PURE__ */ React.createElement(NetImage, { uri: o.vehicleImage, resizeMode: "contain", style: { width: 84, height: 54, backgroundColor: "transparent" } }) : null), p?.vehicle ? /* @__PURE__ */ React.createElement(View, { style: s.plateRow }, /* @__PURE__ */ React.createElement(View, { style: s.plate }, /* @__PURE__ */ React.createElement(Text, { style: s.plateText }, plate || vehicleText)), plate && vehicleText ? /* @__PURE__ */ React.createElement(Text, { style: s.plateSub, numberOfLines: 1 }, vehicleText) : null) : null, /* @__PURE__ */ React.createElement(View, { style: s.driverActions }, p?.phone ? /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: () => Linking.openURL(`tel:${p.phone}`), accessibilityRole: "button", accessibilityLabel: `Call ${name}`, style: s.actionBtn }, /* @__PURE__ */ React.createElement(Phone, { size: 18, color: colors.text }), /* @__PURE__ */ React.createElement(Text, { style: s.actionText }, "Call driver")) : null, canCancel(o) ? /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: onCancel, disabled: cancelling, accessibilityRole: "button", style: [s.actionBtn, s.actionDanger, cancelling && { opacity: 0.5 }] }, /* @__PURE__ */ React.createElement(XCircle, { size: 18, color: colors.danger }), /* @__PURE__ */ React.createElement(Text, { style: [s.actionText, { color: colors.danger }] }, cancelling ? "Please wait..." : "Cancel ride")) : null), o.status === "active" ? /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: shareRideLink, disabled: sharing, accessibilityRole: "button", accessibilityLabel: "Share ride with someone", style: [s.actionBtn, { flex: 0, marginTop: 10 }, sharing && { opacity: 0.5 }] }, /* @__PURE__ */ React.createElement(Share2, { size: 18, color: colors.text }), /* @__PURE__ */ React.createElement(Text, { style: s.actionText }, sharing ? "Please wait..." : "Share ride")) : null);
}
function SearchBar() {
  const s = useThemedStyles(makeStyles);
  const x = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [x]);
  const seg = Math.max(60, w * 0.35);
  return /* @__PURE__ */ React.createElement(View, { style: s.searchTrack, onLayout: (e) => setW(e.nativeEvent.layout.width), accessibilityRole: "progressbar", accessibilityLabel: "Searching for a driver" }, /* @__PURE__ */ React.createElement(Animated.View, { style: [s.searchSeg, { width: seg, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-seg, w] }) }] }] }));
}
function SearchSpinner() {
  const s = useThemedStyles(makeStyles);
  const r = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(r, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [r]);
  return /* @__PURE__ */ React.createElement(Animated.View, { style: [s.spinner, { transform: [{ rotate: r.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }] });
}
function RideSearching({ o, details, onToggle, onBoost, boosting }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return /* @__PURE__ */ React.createElement(View, { style: s.searchCard }, /* @__PURE__ */ React.createElement(View, { style: s.searchHead }, /* @__PURE__ */ React.createElement(SearchSpinner, null), /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, /* @__PURE__ */ React.createElement(Text, { style: s.searchHeadTitle }, "Finding your driver"), /* @__PURE__ */ React.createElement(Text, { style: s.searchSub }, "Please wait, it won't take long\u2026"))), /* @__PURE__ */ React.createElement(SearchBar, null), /* @__PURE__ */ React.createElement(View, { style: s.srchRow }, /* @__PURE__ */ React.createElement(View, { style: s.rideLeft }, o.vehicleImage ? /* @__PURE__ */ React.createElement(NetImage, { uri: o.vehicleImage, resizeMode: "contain", style: { width: 92, height: 60, backgroundColor: "transparent" } }) : /* @__PURE__ */ React.createElement(Car, { size: 34, color: colors.textSecondary }), /* @__PURE__ */ React.createElement(View, { style: { flex: 1, gap: 4 } }, /* @__PURE__ */ React.createElement(Text, { style: s.rideLabel }, "Drop"), /* @__PURE__ */ React.createElement(Text, { style: s.rideName, numberOfLines: 3 }, o.extra?.drop || o.title), /* @__PURE__ */ React.createElement(View, { style: s.payChip }, /* @__PURE__ */ React.createElement(Wallet, { size: 14, color: colors.textSecondary }), /* @__PURE__ */ React.createElement(Text, { style: s.payChipText }, cashLabel(o))))), /* @__PURE__ */ React.createElement(View, { style: s.rideDivider }), /* @__PURE__ */ React.createElement(View, { style: s.rideRight }, /* @__PURE__ */ React.createElement(Text, { style: s.fareValue }, "\u20B9", o.bill.total), /* @__PURE__ */ React.createElement(Text, { style: s.fareLabel }, "Estimated Fare"))), /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: onToggle, accessibilityRole: "button", accessibilityLabel: details ? "Hide trip details" : "Show trip details", accessibilityState: { expanded: details }, style: s.tripBar }, details ? /* @__PURE__ */ React.createElement(ChevronUp, { size: 18, color: colors.text }) : /* @__PURE__ */ React.createElement(ChevronDown, { size: 18, color: colors.text }), /* @__PURE__ */ React.createElement(Text, { style: s.tripBtnText }, "Trip Details")), o.boostSteps?.length || o.fareBoost ? /* @__PURE__ */ React.createElement(View, { style: s.boostBox }, /* @__PURE__ */ React.createElement(View, { style: s.boostHead }, /* @__PURE__ */ React.createElement(TrendingUp, { size: 24, color: colors.primary }), /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, /* @__PURE__ */ React.createElement(Text, { style: s.boostTitle }, o.boostSteps?.length ? "Increase offer for faster pickup" : "Offer is at the maximum"), /* @__PURE__ */ React.createElement(Text, { style: s.boostSub }, o.fareBoost ? `You added \u20B9${o.fareBoost}` : "Get a ride sooner"))), o.boostSteps?.length ? /* @__PURE__ */ React.createElement(View, { style: s.boostRow }, o.boostSteps.map((a) => /* @__PURE__ */ React.createElement(Press, { key: a, feel: true, disabled: boosting, onPress: () => onBoost(a), accessibilityRole: "button", accessibilityLabel: `Add ${a} rupees to the fare`, style: [s.boostChip, boosting && { opacity: 0.5 }] }, /* @__PURE__ */ React.createElement(Text, { style: s.boostChipText }, "+ \u20B9", a)))) : null) : null, details ? /* @__PURE__ */ React.createElement(View, { style: s.tripPanel }, /* @__PURE__ */ React.createElement(View, { style: { flexDirection: "row", gap: 12 } }, /* @__PURE__ */ React.createElement(View, { style: { alignItems: "center", paddingTop: 4 } }, /* @__PURE__ */ React.createElement(View, { style: [s.tripDot, { backgroundColor: colors.success }] }), /* @__PURE__ */ React.createElement(View, { style: [s.tripLine, { backgroundColor: colors.border }] }), /* @__PURE__ */ React.createElement(View, { style: [s.tripDot, { backgroundColor: colors.danger }] })), /* @__PURE__ */ React.createElement(View, { style: { flex: 1, gap: 14 } }, /* @__PURE__ */ React.createElement(View, null, /* @__PURE__ */ React.createElement(Text, { style: s.tripLabel }, "PICKUP"), /* @__PURE__ */ React.createElement(Text, { style: s.tripPlace }, o.extra?.pickup)), (o.extra?.stops || []).map((p, i) => /* @__PURE__ */ React.createElement(View, { key: i }, /* @__PURE__ */ React.createElement(Text, { style: s.tripLabel }, "STOP ", i + 1), /* @__PURE__ */ React.createElement(Text, { style: s.tripPlace }, p.text || "Selected location"))), /* @__PURE__ */ React.createElement(View, null, /* @__PURE__ */ React.createElement(Text, { style: s.tripLabel }, "DROP"), /* @__PURE__ */ React.createElement(Text, { style: s.tripPlace }, o.extra?.drop))))) : null);
}
function RideBusy({ o }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const again = () => {
    const drop = o.dropLocation ? { lat: o.dropLocation.lat, lng: o.dropLocation.lng, text: o.extra?.drop || "" } : void 0;
    nav.navigate("Taxi", { drop, vehicleId: o.vehicleTypeId || void 0 });
  };
  return /* @__PURE__ */ React.createElement(View, { style: s.searchCard, accessibilityLiveRegion: "polite" }, /* @__PURE__ */ React.createElement(View, { style: s.busyHead }, /* @__PURE__ */ React.createElement(Info, { size: 22, color: colors.text }), /* @__PURE__ */ React.createElement(Text, { style: s.searchTitle }, "Captains are busy")), /* @__PURE__ */ React.createElement(Text, { style: [s.fareLabel, { marginTop: 6 }] }, "No captain accepted this ride in time. Nothing was charged."), /* @__PURE__ */ React.createElement(View, { style: [s.hr, { marginVertical: 14 }] }), /* @__PURE__ */ React.createElement(View, { style: { flexDirection: "row", gap: 12 } }, /* @__PURE__ */ React.createElement(View, { style: { alignItems: "center", paddingTop: 4 } }, /* @__PURE__ */ React.createElement(View, { style: [s.tripDot, { backgroundColor: colors.success }] }), /* @__PURE__ */ React.createElement(View, { style: [s.tripLine, { backgroundColor: colors.border }] }), /* @__PURE__ */ React.createElement(View, { style: [s.tripDot, { backgroundColor: colors.danger }] })), /* @__PURE__ */ React.createElement(View, { style: { flex: 1, gap: 12 } }, /* @__PURE__ */ React.createElement(Text, { style: s.tripPlace }, o.extra?.pickup), /* @__PURE__ */ React.createElement(Text, { style: s.tripPlace }, o.extra?.drop))), /* @__PURE__ */ React.createElement(GoldButton, { title: "Try again", onPress: again, service: "taxi", style: { marginTop: 18 } }));
}
function rideStatus(o, eta) {
  const done = o.status === "completed";
  const cancelled = o.status === "cancelled";
  const title = cancelled ? "Ride cancelled" : done ? "Ride completed!" : o.stage === 0 ? "Finding your driver" : o.stage === 1 ? "Your driver is on the way!" : o.stage === 2 ? "Your driver has arrived" : o.serverStatus === "arrived" ? "You have reached your drop" : "You are on your trip";
  const sub = cancelled ? o.payment === "wallet" && o.paid ? "Refunded to your wallet" : o.paid ? "Refund arrives in 3-5 working days" : "No payment was taken" : done ? "Thanks for riding with us" : o.stage === 2 ? "Share your OTP with the driver to start" : o.stage === 3 && o.serverStatus === "arrived" ? "Your driver will end the trip" : [eta ? `Arriving in ${eta}` : "", o.extra?.distanceKm ? `${o.extra.distanceKm} km trip` : ""].filter(Boolean).join(" \u2022 ") || "We will keep this updated";
  return { title, sub };
}
function RideBanner({ o, eta }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const v = useVertical("taxi");
  const done = o.status === "completed";
  const cancelled = o.status === "cancelled";
  const { title, sub } = rideStatus(o, eta);
  return /* @__PURE__ */ React.createElement(View, { style: s.rideBanner }, /* @__PURE__ */ React.createElement(View, { style: [s.rideBannerIcon, { backgroundColor: cancelled ? colors.danger : done ? colors.success : v.color }] }, done ? /* @__PURE__ */ React.createElement(Check, { size: 24, color: colors.onPrimary, strokeWidth: 3 }) : cancelled ? /* @__PURE__ */ React.createElement(XCircle, { size: 24, color: colors.onPrimary }) : /* @__PURE__ */ React.createElement(Navigation, { size: 22, color: v.ink || colors.text })), /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, /* @__PURE__ */ React.createElement(Text, { style: s.rideBannerTitle }, title), /* @__PURE__ */ React.createElement(Text, { style: s.rideBannerSub }, sub)), done || cancelled ? /* @__PURE__ */ React.createElement(Text, { style: s.rideBannerFare }, "\u20B9", o.bill.total) : null);
}
const NotFound = ({ title }) => {
  const { colors } = useTheme();
  return /* @__PURE__ */ React.createElement(View, { style: { flex: 1, backgroundColor: colors.bg } }, /* @__PURE__ */ React.createElement(ScreenHeader, { title }), /* @__PURE__ */ React.createElement(
    EmptyState,
    {
      icon: HelpCircle,
      title: "We could not find this order",
      body: "It may have been removed. Your other orders are in the Orders tab.",
      actionLabel: "Go to orders",
      onAction: () => goToTab("Orders")
    }
  ));
};
function RideTripCard({ o }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return /* @__PURE__ */ React.createElement(View, { style: s.liveTrip }, /* @__PURE__ */ React.createElement(View, { style: { flexDirection: "row", gap: 12 } }, /* @__PURE__ */ React.createElement(View, { style: { alignItems: "center", paddingTop: 4 } }, /* @__PURE__ */ React.createElement(View, { style: [s.tripDot, { backgroundColor: colors.success }] }), /* @__PURE__ */ React.createElement(View, { style: [s.tripLine, { backgroundColor: colors.border }] }), /* @__PURE__ */ React.createElement(View, { style: [s.tripDot, { backgroundColor: colors.danger }] })), /* @__PURE__ */ React.createElement(View, { style: { flex: 1, gap: 14 } }, /* @__PURE__ */ React.createElement(Text, { style: s.tripPlace, numberOfLines: 2 }, o.extra?.pickup), (o.extra?.stops || []).map((p, i) => /* @__PURE__ */ React.createElement(Text, { key: i, style: s.tripPlace, numberOfLines: 1 }, "Stop ", i + 1, ": ", p.text || "Selected location")), /* @__PURE__ */ React.createElement(Text, { style: s.tripPlace, numberOfLines: 2 }, o.extra?.drop))), /* @__PURE__ */ React.createElement(View, { style: [s.hr, { marginVertical: 12 }] }), o.bill.cancellationDue > 0 ? /* @__PURE__ */ React.createElement(View, { style: [s.liveTripFoot, { marginBottom: 6 }] }, /* @__PURE__ */ React.createElement(Text, { style: s.fareLabel }, "Earlier cancellation fee"), /* @__PURE__ */ React.createElement(Text, { style: s.fareLabel }, "\u20B9", o.bill.cancellationDue)) : null, /* @__PURE__ */ React.createElement(View, { style: s.liveTripFoot }, /* @__PURE__ */ React.createElement(Text, { style: s.fareLabel }, cashLabel(o) === "Cash" ? "Paying via cash" : `Paying via ${cashLabel(o)}`), /* @__PURE__ */ React.createElement(Text, { style: s.liveFare }, "\u20B9", o.bill.total)));
}
function RideDriverRow({ o }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const unread = useRideChatUnread(o.id, o.status === "active" && !!o.partner);
  const p = o.partner;
  const name = p?.name || "Your driver";
  const [vehicleText, plate] = String(p?.vehicle || "").split(" \xB7 ");
  return /* @__PURE__ */ React.createElement(View, { style: s.sheetDriver }, /* @__PURE__ */ React.createElement(View, { style: s.sheetAvatar, accessibilityLabel: p?.photo ? `Photo of ${name}` : void 0 }, /* @__PURE__ */ React.createElement(Text, { style: s.sheetAvatarText }, name.slice(0, 1).toUpperCase()), p?.photo ? /* @__PURE__ */ React.createElement(NetImage, { uri: p.photo, style: s.sheetPhoto }) : null), /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, /* @__PURE__ */ React.createElement(View, { style: s.sheetNameRow }, /* @__PURE__ */ React.createElement(Text, { style: s.sheetName, numberOfLines: 1 }, name)), p?.vehicle ? /* @__PURE__ */ React.createElement(View, { style: s.sheetPlateRow }, /* @__PURE__ */ React.createElement(View, { style: s.sheetPlate }, /* @__PURE__ */ React.createElement(Text, { style: s.sheetPlateText, numberOfLines: 1 }, plate || vehicleText)), plate && vehicleText ? /* @__PURE__ */ React.createElement(Text, { style: s.sheetVehicle, numberOfLines: 1 }, vehicleText) : null, p?.rating ? /* @__PURE__ */ React.createElement(View, { style: s.sheetRate }, /* @__PURE__ */ React.createElement(Star, { size: 12, color: colors.gold, fill: colors.gold }), /* @__PURE__ */ React.createElement(Text, { style: s.sheetRateText }, Number(p.rating).toFixed(1))) : null) : null), /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: () => nav.navigate("RideChat", { rideId: o.id, name, phone: p?.phone || "", plate: plate || vehicleText || "" }), accessibilityRole: "button", accessibilityLabel: unread ? `Message ${name}, ${unread} new` : `Message ${name}`, style: s.sheetChat }, /* @__PURE__ */ React.createElement(MessageCircle, { size: 20, color: colors.text }), unread > 0 ? /* @__PURE__ */ React.createElement(View, { style: s.chatBadge }, /* @__PURE__ */ React.createElement(Text, { style: s.chatBadgeText }, unread > 9 ? "9+" : unread)) : null), p?.phone ? /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: () => Linking.openURL(`tel:${p.phone}`), accessibilityRole: "button", accessibilityLabel: `Call ${name}`, style: s.sheetCall }, /* @__PURE__ */ React.createElement(Phone, { size: 20, color: colors.onPrimary })) : null);
}
function RideSheetActions({ o, onCancel, cancelling }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const toast = useToast();
  const [sharing, setSharing] = useState(false);
  const shareRideLink = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const { url } = await shareRide(o.id);
      await Share.share({ message: `Follow my ride live: ${url}` });
    } catch (e) {
      toast.show(e?.message || "Could not make the link. Please try again.");
    } finally {
      setSharing(false);
    }
  };
  return /* @__PURE__ */ React.createElement(View, { style: s.sheetActions }, /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: shareRideLink, disabled: sharing, accessibilityRole: "button", accessibilityLabel: "Share ride with someone", style: [s.actionBtn, sharing && { opacity: 0.5 }] }, /* @__PURE__ */ React.createElement(Share2, { size: 18, color: colors.text }), /* @__PURE__ */ React.createElement(Text, { style: s.actionText }, sharing ? "Please wait..." : "Share ride")), canCancel(o) ? /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: onCancel, disabled: cancelling, accessibilityRole: "button", accessibilityLabel: "Cancel ride", style: [s.actionBtn, s.actionDanger, cancelling && { opacity: 0.5 }] }, /* @__PURE__ */ React.createElement(XCircle, { size: 18, color: colors.danger }), /* @__PURE__ */ React.createElement(Text, { style: [s.actionText, { color: colors.danger }] }, cancelling ? "Please wait..." : "Cancel ride")) : null);
}
function RideLiveView({ o, eta, driverPos, rideMap, tripOpen, onToggleTrip, onBoost, boosting, onCancel, cancelling }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const mapStyle = useMapStyle();
  const map = useRef(null);
  const [ready, setReady] = useState(false);
  const maxH = Math.round(height * 0.72);
  const bottomPad = insets.bottom + 12;
  const [fullH, setFullH] = useState(0);
  const [peekH, setPeekH] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const ty = useRef(new Animated.Value(0)).current;
  const dragFrom = useRef(0);
  const peekY = Math.max(0, fullH - peekH);
  const peekYRef = useRef(0);
  peekYRef.current = peekY;
  const snap = useCallback(
    (toPeek) => {
      setPeeking(toPeek);
      Animated.timing(ty, { toValue: toPeek ? peekYRef.current : 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    },
    [ty]
  );
  const pan = useMemo(
    () => PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => ty.stopAnimation((v) => {
        dragFrom.current = v;
      }),
      onPanResponderMove: (_, g) => ty.setValue(Math.min(Math.max(dragFrom.current + g.dy, 0), peekYRef.current)),
      onPanResponderRelease: (_, g) => {
        const y = Math.min(Math.max(dragFrom.current + g.dy, 0), peekYRef.current);
        snap(g.vy > 0.4 ? true : g.vy < -0.4 ? false : y > peekYRef.current / 2);
      }
    }),
    [ty, snap]
  );
  useEffect(() => {
    if (peeking) ty.setValue(peekY);
  }, [peekY, peeking, ty]);
  const sheetH = fullH ? peeking ? peekH : fullH : 360;
  const pickup = o.pickupLocation;
  const drop = o.dropLocation;
  const searching = o.stage === 0;
  const toPickup = o.stage >= 1 && o.stage <= 2;
  const driver = o.stage >= 1 ? driverPos : null;
  const path = useMemo(() => decodePolyline(rideMap.polyline), [rideMap.polyline]);
  const vehicle = useMemo(() => ({ name: o.title, image: o.vehicleImage, icon: o.vehicleIcon }), [o.title, o.vehicleImage, o.vehicleIcon]);
  const short = (t) => String(t || "").split(",").slice(0, 2).join(",").trim();
  useEffect(() => {
    if (!ready || !map.current) return;
    const pts = (searching ? [pickup] : toPickup ? [driver, pickup] : [pickup, drop, driver]).filter(Boolean).map((p) => ({ latitude: p.lat, longitude: p.lng }));
    if (pts.length === 1) {
      map.current.animateToRegion({ latitude: pts[0].latitude, longitude: pts[0].longitude, latitudeDelta: 0.012, longitudeDelta: 0.012 }, 400);
    } else if (pts.length > 1) {
      map.current.fitToCoordinates(pts, { edgePadding: { top: 40, right: 56, bottom: 40, left: 56 }, animated: true });
    }
  }, [ready, searching, toPickup, pickup?.lat, pickup?.lng, drop?.lat, drop?.lng, driver?.lat, driver?.lng, sheetH]);
  const goBack = () => nav.canGoBack() ? nav.goBack() : goToTab("Home");
  const showOtp = !!o.otp && o.stage >= 1;
  return /* @__PURE__ */ React.createElement(View, { style: { flex: 1, backgroundColor: colors.bg } }, /* @__PURE__ */ React.createElement(
    MapView,
    {
      ref: map,
      provider: PROVIDER_GOOGLE,
      style: StyleSheet.absoluteFill,
      customMapStyle: mapStyle,
      initialRegion: pickup ? { latitude: pickup.lat, longitude: pickup.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 } : void 0,
      mapPadding: { top: insets.top + 64, right: 0, bottom: sheetH, left: 0 },
      onMapReady: () => setReady(true),
      toolbarEnabled: false,
      showsCompass: false,
      showsMyLocationButton: false,
      accessibilityLabel: "Live map of your ride"
    },
    searching && pickup ? /* @__PURE__ */ React.createElement(Circle, { center: { latitude: pickup.lat, longitude: pickup.lng }, radius: 260, fillColor: `${colors.primary}22`, strokeColor: `${colors.primary}66`, strokeWidth: 1 }) : null,
    path.length > 1 ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Polyline, { coordinates: path, strokeColor: colors.surface, strokeWidth: 10, lineJoin: "round", lineCap: "round", zIndex: 1 }), /* @__PURE__ */ React.createElement(Polyline, { coordinates: path, strokeColor: colors.text, strokeWidth: 5, lineJoin: "round", lineCap: "round", zIndex: 2 })) : null,
    pickup ? /* @__PURE__ */ React.createElement(LabelPin, { coordinate: { latitude: pickup.lat, longitude: pickup.lng }, label: short(o.extra?.pickup) || "Pickup", color: colors.success }) : null,
    drop && !toPickup ? /* @__PURE__ */ React.createElement(LabelPin, { coordinate: { latitude: drop.lat, longitude: drop.lng }, label: short(o.extra?.drop) || "Drop", color: colors.danger }) : null,
    searching ? (rideMap.cars || []).map((c) => /* @__PURE__ */ React.createElement(DriverMarker, { key: c.id, coordinate: { latitude: c.lat, longitude: c.lng }, vehicle })) : null,
    driver ? /* @__PURE__ */ React.createElement(DriverMarker, { coordinate: { latitude: driver.lat, longitude: driver.lng }, vehicle }) : null
  ), /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: goBack, accessibilityLabel: "Back", accessibilityRole: "button", style: [s.liveBack, { top: insets.top + 12 }] }, /* @__PURE__ */ React.createElement(ArrowLeft, { size: 22, color: colors.text })), /* @__PURE__ */ React.createElement(
    Animated.View,
    {
      style: [s.liveSheet, { maxHeight: maxH, transform: [{ translateY: ty }] }],
      onLayout: (e) => setFullH(Math.round(e.nativeEvent.layout.height))
    },
    /* @__PURE__ */ React.createElement(View, { ...pan.panHandlers, onLayout: (e) => setPeekH(Math.round(e.nativeEvent.layout.height)) }, /* @__PURE__ */ React.createElement(Press, { onPress: () => snap(!peeking), accessibilityRole: "button", accessibilityLabel: peeking ? "Show ride details" : "Show more of the map", style: s.sheetGrab }, /* @__PURE__ */ React.createElement(View, { style: [s.liveHandle, { backgroundColor: colors.border }] })), /* @__PURE__ */ React.createElement(View, { style: [s.sheetPeek, { paddingBottom: bottomPad }] }, searching ? /* @__PURE__ */ React.createElement(RideSearching, { o, details: tripOpen, onToggle: onToggleTrip, onBoost, boosting }) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(View, null, /* @__PURE__ */ React.createElement(Text, { style: s.sheetTitle, numberOfLines: 1 }, rideStatus(o, eta).title), /* @__PURE__ */ React.createElement(Text, { style: s.sheetSub, numberOfLines: 1 }, rideStatus(o, eta).sub)), showOtp ? /* @__PURE__ */ React.createElement(View, { style: s.sheetOtp, accessibilityLabel: `Share this OTP with your driver: ${String(o.otp).split("").join(" ")}` }, /* @__PURE__ */ React.createElement(Text, { style: s.sheetOtpLabel }, "Share this OTP with your driver"), /* @__PURE__ */ React.createElement(Text, { style: s.sheetOtpCode }, o.otp)) : null, o.partner ? /* @__PURE__ */ React.createElement(RideDriverRow, { o }) : null))),
    /* @__PURE__ */ React.createElement(ScrollView, { style: s.sheetMore, showsVerticalScrollIndicator: false, bounces: false, contentContainerStyle: [s.liveBody, { paddingBottom: bottomPad }] }, searching ? /* @__PURE__ */ React.createElement(RideSheetActions, { o, onCancel, cancelling }) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(RideTripCard, { o }), /* @__PURE__ */ React.createElement(RideSheetActions, { o, onCancel, cancelling })))
  ));
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const whenOf = (ms) => {
  const d = new Date(ms);
  const h = d.getHours();
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`;
};
function RideCompleted({ o, onRate }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const p = o.partner;
  const name = p?.name || "your driver";
  const parts = String(p?.vehicle || "").split(" \xB7 ");
  const plate = parts.length > 1 ? parts[1] : parts[0];
  const vehicleText = parts.length > 1 ? parts[0] : "";
  const stats = [
    o.extra?.distanceKm ? { Icon: MapPin, text: `${o.extra.distanceKm} km` } : null,
    o.extra?.minutes ? { Icon: Clock, text: `${Math.max(1, Math.round(o.extra.minutes))} min` } : null,
    o.createdAt ? { Icon: Calendar, text: whenOf(o.createdAt) } : null
  ].filter(Boolean);
  const again = () => {
    const drop = o.dropLocation ? { lat: o.dropLocation.lat, lng: o.dropLocation.lng, text: o.extra?.drop || "" } : void 0;
    nav.navigate("Taxi", { drop, vehicleId: o.vehicleTypeId || void 0 });
  };
  return /* @__PURE__ */ React.createElement(View, { style: { gap: 14 } }, /* @__PURE__ */ React.createElement(View, { style: s.rcHero }, /* @__PURE__ */ React.createElement(View, { style: s.rcHalo }, /* @__PURE__ */ React.createElement(View, { style: [s.rcDash, { top: 10, left: 6, backgroundColor: colors.green, transform: [{ rotate: "-30deg" }] }] }), /* @__PURE__ */ React.createElement(View, { style: [s.rcDash, { top: 4, left: 40, backgroundColor: colors.gold, transform: [{ rotate: "20deg" }] }] }), /* @__PURE__ */ React.createElement(View, { style: [s.rcDash, { top: 26, right: 2, backgroundColor: colors.gold, transform: [{ rotate: "-70deg" }] }] }), /* @__PURE__ */ React.createElement(View, { style: [s.rcDash, { top: 16, right: 22, backgroundColor: colors.green, transform: [{ rotate: "40deg" }] }] }), /* @__PURE__ */ React.createElement(View, { style: s.rcCheck }, /* @__PURE__ */ React.createElement(Check, { size: 32, color: colors.onPrimary, strokeWidth: 3.2 }))), /* @__PURE__ */ React.createElement(Text, { style: s.rcTitle }, "Ride completed"), /* @__PURE__ */ React.createElement(Text, { style: s.rcFare }, "\u20B9", o.bill.total), /* @__PURE__ */ React.createElement(View, { style: s.rcPaid }, /* @__PURE__ */ React.createElement(CheckCircle2, { size: 16, color: colors.green }), /* @__PURE__ */ React.createElement(Text, { style: s.rcPaidText }, o.paid || o.payment !== "cod" ? "Paid" : "Paid in cash", " \xB7 Thanks for riding with us"))), stats.length ? /* @__PURE__ */ React.createElement(View, { style: s.rcStats }, stats.map(({ Icon, text }, i) => /* @__PURE__ */ React.createElement(React.Fragment, { key: text }, i > 0 ? /* @__PURE__ */ React.createElement(View, { style: s.rcStatSep }) : null, /* @__PURE__ */ React.createElement(View, { style: [s.rcStat, i === stats.length - 1 && stats.length > 1 && s.rcStatWide] }, /* @__PURE__ */ React.createElement(Icon, { size: 15, color: colors.text }), /* @__PURE__ */ React.createElement(Text, { style: s.rcStatText, numberOfLines: 1 }, text))))) : null, p ? /* @__PURE__ */ React.createElement(View, { style: [s.rcCard, s.rcDriver] }, /* @__PURE__ */ React.createElement(View, { style: s.rcAvatarWrap }, /* @__PURE__ */ React.createElement(View, { style: s.rcAvatar, accessibilityLabel: p.photo ? `Photo of ${name}` : void 0 }, /* @__PURE__ */ React.createElement(Text, { style: s.rcAvatarText }, name.slice(0, 1).toUpperCase()), p.photo ? /* @__PURE__ */ React.createElement(NetImage, { uri: p.photo, style: s.rcPhoto }) : null), /* @__PURE__ */ React.createElement(View, { style: s.rcVehicleBadge }, /* @__PURE__ */ React.createElement(Car, { size: 12, color: colors.surface }))), /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, /* @__PURE__ */ React.createElement(View, { style: s.sheetNameRow }, /* @__PURE__ */ React.createElement(Text, { style: s.rcName, numberOfLines: 1 }, name), p.rating ? /* @__PURE__ */ React.createElement(View, { style: s.sheetRate }, /* @__PURE__ */ React.createElement(Star, { size: 12, color: colors.gold, fill: colors.gold }), /* @__PURE__ */ React.createElement(Text, { style: s.rcRateText }, Number(p.rating).toFixed(1))) : null), plate || vehicleText ? /* @__PURE__ */ React.createElement(View, { style: s.rcPlate }, /* @__PURE__ */ React.createElement(Text, { style: s.rcPlateText, numberOfLines: 1 }, plate || vehicleText)) : null), p.phone ? /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: () => Linking.openURL(`tel:${p.phone}`), accessibilityRole: "button", accessibilityLabel: `Call ${name}`, style: s.rcCall }, /* @__PURE__ */ React.createElement(Phone, { size: 18, color: colors.text })) : null) : null, /* @__PURE__ */ React.createElement(View, { style: s.rcCard }, /* @__PURE__ */ React.createElement(View, { style: s.rcHeadRow }, /* @__PURE__ */ React.createElement(Route, { size: 18, color: colors.text }), /* @__PURE__ */ React.createElement(Text, { style: s.rcHead }, "Trip details")), /* @__PURE__ */ React.createElement(View, { style: { flexDirection: "row", gap: 14 } }, /* @__PURE__ */ React.createElement(View, { style: { alignItems: "center", paddingTop: 4 } }, /* @__PURE__ */ React.createElement(View, { style: [s.rcDot, { backgroundColor: colors.success }] }), /* @__PURE__ */ React.createElement(View, { style: [s.tripLine, { backgroundColor: colors.border }] }), /* @__PURE__ */ React.createElement(View, { style: [s.rcDot, { backgroundColor: colors.danger }] })), /* @__PURE__ */ React.createElement(View, { style: { flex: 1, gap: 16 } }, /* @__PURE__ */ React.createElement(View, null, /* @__PURE__ */ React.createElement(Text, { style: s.tripLabel }, "PICKUP"), /* @__PURE__ */ React.createElement(Text, { style: s.rcPlace }, o.extra?.pickup)), (o.extra?.stops || []).map((q, i) => /* @__PURE__ */ React.createElement(View, { key: i }, /* @__PURE__ */ React.createElement(Text, { style: s.tripLabel }, "STOP ", i + 1), /* @__PURE__ */ React.createElement(Text, { style: s.rcPlace }, q.text || "Selected location"))), /* @__PURE__ */ React.createElement(View, null, /* @__PURE__ */ React.createElement(Text, { style: s.tripLabel }, "DROP"), /* @__PURE__ */ React.createElement(Text, { style: s.rcPlace }, o.extra?.drop))))), /* @__PURE__ */ React.createElement(View, { style: s.rcCard }, /* @__PURE__ */ React.createElement(View, { style: s.rcHeadRow }, /* @__PURE__ */ React.createElement(Receipt, { size: 18, color: colors.text }), /* @__PURE__ */ React.createElement(Text, { style: s.rcHead }, "Fare breakdown")), /* @__PURE__ */ React.createElement(Row, { k: "Ride fare", v: `\u20B9${o.bill.subtotal}` }), o.bill.cancellationDue > 0 ? /* @__PURE__ */ React.createElement(Row, { k: "Earlier cancellation fee", v: `\u20B9${o.bill.cancellationDue}` }) : null, /* @__PURE__ */ React.createElement(View, { style: s.rcTotal }, /* @__PURE__ */ React.createElement(Text, { style: s.rcTotalK }, "Total"), /* @__PURE__ */ React.createElement(Text, { style: s.rcTotalV }, "\u20B9", o.bill.total)), /* @__PURE__ */ React.createElement(View, { style: s.rcPay }, /* @__PURE__ */ React.createElement(Wallet, { size: 16, color: colors.textSecondary }), /* @__PURE__ */ React.createElement(Text, { style: s.rcPayText }, cashLabel(o)))), /* @__PURE__ */ React.createElement(View, { style: s.rcRate }, /* @__PURE__ */ React.createElement(View, { style: s.rcRateIcon }, /* @__PURE__ */ React.createElement(Star, { size: 20, color: colors.primary })), /* @__PURE__ */ React.createElement(View, { style: { flex: 1 } }, /* @__PURE__ */ React.createElement(Text, { style: s.rcRateTitle }, o.rating ? "Thanks for rating!" : "How was your ride?"), /* @__PURE__ */ React.createElement(Text, { style: s.rcRateSub }, "Your feedback helps us improve")), /* @__PURE__ */ React.createElement(View, { style: { flexDirection: "row" } }, [1, 2, 3, 4, 5].map((n) => /* @__PURE__ */ React.createElement(Press, { key: n, disabled: !!o.rating, onPress: () => onRate(n), accessibilityRole: "button", accessibilityLabel: `Rate ${n} star${n > 1 ? "s" : ""}`, style: s.rcStar }, /* @__PURE__ */ React.createElement(Star, { size: 20, color: colors.primary, fill: n <= o.rating ? colors.primary : "transparent" }))))), /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: again, accessibilityRole: "button", accessibilityLabel: "Book this ride again" }, /* @__PURE__ */ React.createElement(LinearGradient, { colors: colors.primaryGradient || [colors.primary, colors.primaryDark], start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, style: s.rcAgain }, /* @__PURE__ */ React.createElement(Text, { style: s.rcAgainText }, "Book again"), /* @__PURE__ */ React.createElement(ArrowRight, { size: 18, color: colors.onPrimary, strokeWidth: 2.6 }))));
}
function RideCompletedScreen({ o, onRate }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  return /* @__PURE__ */ React.createElement(View, { style: { flex: 1, backgroundColor: colors.bg } }, /* @__PURE__ */ React.createElement(LinearGradient, { colors: [colors.greenLight, colors.bg], style: s.rcWash, pointerEvents: "none" }), /* @__PURE__ */ React.createElement(View, { style: [s.rcBar, { paddingTop: insets.top + 8 }] }, /* @__PURE__ */ React.createElement(Press, { onPress: () => nav.canGoBack() ? nav.goBack() : goToTab("Home"), accessibilityRole: "button", accessibilityLabel: "Go back", style: s.rcBack }, /* @__PURE__ */ React.createElement(ArrowLeft, { size: 22, color: colors.text })), /* @__PURE__ */ React.createElement(Text, { style: s.rcBarTitle, accessibilityRole: "header" }, "Ride details"), /* @__PURE__ */ React.createElement(View, { style: s.rcBack })), /* @__PURE__ */ React.createElement(ScrollView, { showsVerticalScrollIndicator: false, contentContainerStyle: { padding: 16, paddingBottom: insets.bottom + 30 } }, /* @__PURE__ */ React.createElement(RideCompleted, { o, onRate })));
}
export function OrderTrackingScreen() {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const { params } = useRoute();
  const insets = useSafeAreaInsets();
  const dialog = useDialog();
  const toast = useToast();
  const { getOrder, cancelOrder, rateOrder, boostRide, loadOrder, live: socketLive } = useOrders();
  const { reload: reloadWallet } = useWallet();
  const o = getOrder(params?.id);
  const route = useLiveRoute(o);
  const [boosting, setBoosting] = useState(false);
  const rideDriver = useRideDriver(o);
  const rideMap = useRideMap(o, rideDriver || o?.driverLocation || null);
  const busy = useRef(false);
  const [cancelling, setCancelling] = useState(false);
  const [reasonAsk, setReasonAsk] = useState(null);
  const [tripOpen, setTripOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    if (params?.id) {
      loadOrder(params.id, params.type).finally(() => alive && setLoaded(true));
    }
    return () => {
      alive = false;
    };
  }, [params?.id, params?.type, loadOrder]);
  const live = o?.status === "active";
  const focused = useIsFocused();
  useEffect(() => {
    if (!params?.id || !live || !focused) return void 0;
    const t = setInterval(() => {
      loadOrder(params.id, params.type);
    }, socketLive && o?.type !== "ride" ? 3e4 : 4e3);
    return () => clearInterval(t);
  }, [params?.id, params?.type, live, focused, loadOrder, socketLive, o?.type]);
  if (!o) {
    if (!loaded && params?.id) {
      return /* @__PURE__ */ React.createElement(View, { style: { flex: 1, backgroundColor: colors.bg } }, /* @__PURE__ */ React.createElement(ScreenHeader, { title: "Track order" }), /* @__PURE__ */ React.createElement(View, { style: { padding: 16, gap: 12 } }, /* @__PURE__ */ React.createElement(Skeleton, { height: 110 }), /* @__PURE__ */ React.createElement(Skeleton, { height: 150 })));
    }
    return /* @__PURE__ */ React.createElement(NotFound, { title: "Track order" });
  }
  const isRide = o.type === "ride";
  const noun = nounOf(o);
  const showPartner = o.status === "active" && !!o.partner && o.stage >= (o.type === "food" ? 3 : o.type === "grocery" ? 2 : 1);
  const eta = route.eta ? `${route.eta} min` : o.eta || "";
  const cancel = async () => {
    if (busy.current) return;
    busy.current = true;
    setCancelling(true);
    try {
      let reason = "Cancelled by customer";
      const reasons = isRide ? await listCancelReasons() : [];
      if (reasons.length) {
        const picked = await new Promise((resolve) => setReasonAsk({ list: reasons, resolve }));
        if (!picked) return;
        reason = picked;
      } else {
        const ok = await dialog.confirm({
          title: `Cancel this ${noun}?`,
          body: "This cannot be undone.",
          confirmLabel: `Cancel ${noun}`,
          cancelLabel: `Keep ${noun}`,
          destructive: true
        });
        if (!ok) return;
      }
      const r = await cancelOrder(o.id, reason);
      if (!r.ok) {
        haptic("error");
        toast.show(
          r.message || `Too late to cancel. This ${noun} has already moved on.`,
          { tone: "error" }
        );
        return;
      }
      reloadWallet();
      const refunded = Number(r.refund?.amount) || 0;
      const cap = `${noun[0].toUpperCase()}${noun.slice(1)}`;
      toast.show(
        refunded > 0 ? `${cap} cancelled. \u20B9${refunded} will be refunded${o.payment === "wallet" ? " to your wallet" : ""}.` : `${cap} cancelled.`,
        { tone: "success" }
      );
    } finally {
      busy.current = false;
      setCancelling(false);
    }
  };
  const boost = async (amount) => {
    if (boosting) return;
    setBoosting(true);
    try {
      await boostRide(o.id, amount);
      haptic("success");
      toast.show(`Fare raised by \u20B9${amount}.`, { tone: "success" });
    } catch (e) {
      toast.show(e?.message || "Could not raise the fare.", { tone: "error" });
    } finally {
      setBoosting(false);
    }
  };
  const rate = async (r) => {
    try {
      await rateOrder(o.id, r);
    } catch (e) {
      toast.show(e?.message || "Could not save your rating.", { tone: "error" });
    }
  };
  if (isRide && !o.isParcel && o.status === "active") {
    return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(
      RideLiveView,
      {
        o,
        eta,
        driverPos: rideDriver || o.driverLocation || null,
        rideMap,
        tripOpen,
        onToggleTrip: () => setTripOpen((v) => !v),
        onBoost: boost,
        boosting,
        onCancel: cancel,
        cancelling
      }
    ), /* @__PURE__ */ React.createElement(
      CancelReasonSheet,
      {
        visible: !!reasonAsk,
        reasons: reasonAsk?.list,
        noun,
        onPick: (r) => {
          reasonAsk?.resolve(r);
          setReasonAsk(null);
        },
        onClose: () => {
          reasonAsk?.resolve(null);
          setReasonAsk(null);
        }
      }
    ));
  }
  if (isRide && !o.isParcel && o.status === "completed") {
    return /* @__PURE__ */ React.createElement(RideCompletedScreen, { o, onRate: rate });
  }
  return /* @__PURE__ */ React.createElement(View, { style: { flex: 1, backgroundColor: colors.bg } }, /* @__PURE__ */ React.createElement(
    PageHeader,
    {
      title: isRide ? o.isParcel ? "Your parcel" : "Your ride" : o.type === "service" ? "Your booking" : "Track order",
      subtitle: o.title,
      left: /* @__PURE__ */ React.createElement(Press, { onPress: () => nav.goBack(), accessibilityRole: "button", accessibilityLabel: "Go back", style: s.trackBack }, /* @__PURE__ */ React.createElement(ArrowLeft, { size: 22, color: colors.text }))
    }
  ), /* @__PURE__ */ React.createElement(
    ScrollView,
    {
      contentContainerStyle: s.trackList,
      showsVerticalScrollIndicator: false
    },
    isRide && !o.isParcel ? o.status === "active" && o.stage === 0 ? /* @__PURE__ */ React.createElement(RideSearching, { o, details: tripOpen, onToggle: () => setTripOpen((v) => !v), onBoost: boost, boosting }) : o.status === "cancelled" && o.cancelReason === "no_driver_available" ? /* @__PURE__ */ React.createElement(RideBusy, { o }) : /* @__PURE__ */ React.createElement(RideBanner, { o, eta }) : /* @__PURE__ */ React.createElement(View, { style: [s.hero, { backgroundColor: statusColor(o, colors) }] }, /* @__PURE__ */ React.createElement(View, { style: s.heroTop }, /* @__PURE__ */ React.createElement(View, { style: s.heroIcon }, o.status === "cancelled" ? /* @__PURE__ */ React.createElement(XCircle, { size: 18, color: colors.onPrimary }) : o.status === "completed" ? /* @__PURE__ */ React.createElement(Check, { size: 18, color: colors.onPrimary, strokeWidth: 3 }) : /* @__PURE__ */ React.createElement(Clock, { size: 18, color: colors.onPrimary })), /* @__PURE__ */ React.createElement(Text, { style: s.heroLabel }, o.status === "active" && eta ? "Estimated arrival" : "Status")), /* @__PURE__ */ React.createElement(Text, { style: s.heroTitle }, o.status === "active" && eta ? eta : statusText(o)), /* @__PURE__ */ React.createElement(Text, { style: s.heroSub }, o.status === "active" ? eta ? statusText(o) : "We will keep this updated" : o.status === "cancelled" ? o.payment === "wallet" && o.paid ? "Refunded to your wallet" : o.paid ? "Refund arrives in 3-5 working days" : "No payment was taken" : "Thanks for choosing Appzeto"), o.status !== "cancelled" ? /* @__PURE__ */ React.createElement(View, { style: s.heroSteps, accessibilityLabel: `Step ${Math.min(o.stage + 1, STAGES[o.type].length)} of ${STAGES[o.type].length}` }, STAGES[o.type].map((label, i) => /* @__PURE__ */ React.createElement(View, { key: label, style: [s.heroStep, (o.status === "completed" || i <= o.stage) && s.heroStepOn] }))) : null),
    o.status === "active" && o.type !== "service" && /* @__PURE__ */ React.createElement(View, { style: { marginTop: 14 } }, /* @__PURE__ */ React.createElement(
      LiveMap,
      {
        from: isRide ? o.pickupLocation : o.storeLocation,
        to: o.dropLocation,
        rider: route.rider || (isRide ? rideDriver || o.driverLocation : null),
        polyline: isRide && !o.isParcel ? rideMap.polyline : route.polyline,
        stops: isRide ? o.extra?.stops : null,
        cars: isRide && !o.isParcel ? rideMap.cars : null,
        carVehicle: { name: o.title, image: o.vehicleImage, icon: o.vehicleIcon },
        height: isRide && !o.isParcel ? 250 : 170
      }
    )),
    o.status === "active" && !!o.otp && (isRide && o.stage >= 1 || !isRide && showPartner) ? /* @__PURE__ */ React.createElement(View, { style: s.otp }, /* @__PURE__ */ React.createElement(Text, { style: s.otpLabel }, o.isParcel ? "Pickup code: give it to the driver when they take the parcel" : isRide ? "Share this OTP with your driver" : "Share this OTP with the delivery partner on arrival"), /* @__PURE__ */ React.createElement(Text, { style: s.otpCode }, o.otp)) : null,
    o.status === "active" && o.isParcel && !!o.deliveryOtp ? /* @__PURE__ */ React.createElement(View, { style: [s.otp, { marginTop: 10 }] }, /* @__PURE__ */ React.createElement(Text, { style: s.otpLabel }, "Delivery code: tell it to the receiver. The driver needs it to hand over the parcel"), /* @__PURE__ */ React.createElement(Text, { style: s.otpCode }, o.deliveryOtp)) : null,
    showPartner && /* @__PURE__ */ React.createElement(View, { style: { marginTop: 14 } }, isRide && !o.isParcel ? /* @__PURE__ */ React.createElement(RideDriverCard, { o, onCancel: cancel, cancelling }) : /* @__PURE__ */ React.createElement(PartnerCard, { o })),
    isRide && !o.isParcel && o.status === "active" && !showPartner && canCancel(o) ? /* @__PURE__ */ React.createElement(Press, { feel: true, onPress: cancel, disabled: cancelling, accessibilityRole: "button", style: [s.actionBtn, s.actionDanger, { marginTop: 14 }, cancelling && { opacity: 0.5 }] }, /* @__PURE__ */ React.createElement(XCircle, { size: 18, color: colors.danger }), /* @__PURE__ */ React.createElement(Text, { style: [s.actionText, { color: colors.danger }] }, cancelling ? "Please wait..." : "Cancel ride")) : null,
    o.status !== "cancelled" && !(isRide && !o.isParcel) && /* @__PURE__ */ React.createElement(Section, { title: "Progress" }, /* @__PURE__ */ React.createElement(Timeline, { o })),
    isRide && !o.isParcel && o.status === "active" && o.stage === 0 ? null : /* @__PURE__ */ React.createElement(Section, { title: isRide ? o.isParcel ? "Parcel" : "Trip" : "Order summary" }, /* @__PURE__ */ React.createElement(View, { style: s.panel }, isRide ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Row, { k: "Pickup", v: o.extra?.pickup }), /* @__PURE__ */ React.createElement(Row, { k: "Drop", v: o.extra?.drop }), o.isParcel && o.parcel ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Row, { k: "Parcel", v: [o.parcel.category, o.parcel.weight].filter(Boolean).join(" \xB7 ") }), /* @__PURE__ */ React.createElement(Row, { k: "Sender", v: `${o.parcel.senderName} \xB7 ${o.parcel.senderMobile}` }), /* @__PURE__ */ React.createElement(Row, { k: "Receiver", v: `${o.parcel.receiverName} \xB7 ${o.parcel.receiverMobile}` }), /* @__PURE__ */ React.createElement(Row, { k: "Pays", v: o.parcel.payer === "receiver" ? "Receiver, on delivery" : "Sender" })) : /* @__PURE__ */ React.createElement(Row, { k: "Ride", v: o.extra?.ride })) : o.type === "service" ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Row, { k: "Service", v: o.items?.[0]?.name }), /* @__PURE__ */ React.createElement(Row, { k: "Slot", v: `${o.extra?.date}, ${o.extra?.slot}` })) : (o.items ?? []).map((i) => /* @__PURE__ */ React.createElement(Row, { key: i.id, k: `${i.qty} \xD7 ${i.name}`, v: `\u20B9${i.qty * i.price}` })), isRide || o.type === "service" ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(View, { style: s.hr }), o.bill.cancellationDue > 0 ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Row, { k: "Ride fare", v: `\u20B9${o.bill.subtotal}` }), /* @__PURE__ */ React.createElement(Row, { k: "Earlier cancellation fee", v: `\u20B9${o.bill.cancellationDue}` })) : null, /* @__PURE__ */ React.createElement(Row, { k: "Total", v: `\u20B9${o.bill.total}`, bold: true })) : null, /* @__PURE__ */ React.createElement(Row, { k: "Payment", v: cashLabel(o) })), !isRide && o.type !== "service" && o.bill ? /* @__PURE__ */ React.createElement(View, { style: { marginTop: 12 } }, /* @__PURE__ */ React.createElement(BillBlock, { o })) : null),
    o.status === "completed" && /* @__PURE__ */ React.createElement(RateBlock, { o, onRate: rate }),
    canCancel(o) && !(isRide && !o.isParcel) && /* @__PURE__ */ React.createElement(
      Press,
      {
        onPress: cancel,
        disabled: cancelling,
        style: [s.cancel, cancelling && { opacity: 0.5 }]
      },
      /* @__PURE__ */ React.createElement(Text, { style: s.cancelText }, cancelling ? "Please wait..." : `Cancel ${noun}`)
    )
  ), /* @__PURE__ */ React.createElement(
    CancelReasonSheet,
    {
      visible: !!reasonAsk,
      reasons: reasonAsk?.list,
      noun,
      onPick: (r) => {
        reasonAsk?.resolve(r);
        setReasonAsk(null);
      },
      onClose: () => {
        reasonAsk?.resolve(null);
        setReasonAsk(null);
      }
    }
  ));
}
function RateBlock({ o, onRate }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return /* @__PURE__ */ React.createElement(Section, { title: o.rating ? "Thanks for rating!" : o.type === "ride" && !o.isParcel ? "How was your ride?" : "Rate your experience" }, /* @__PURE__ */ React.createElement(
    View,
    {
      style: [
        s.panel,
        { flexDirection: "row", justifyContent: "center", gap: 10 }
      ]
    },
    [1, 2, 3, 4, 5].map((n) => /* @__PURE__ */ React.createElement(Press, { key: n, disabled: !!o.rating, onPress: () => onRate(n) }, /* @__PURE__ */ React.createElement(
      Star,
      {
        size: 34,
        color: colors.gold,
        fill: n <= o.rating ? colors.gold : "transparent"
      }
    )))
  ));
}
const Row = ({ k, v, bold, green }) => {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  if (v === void 0 || v === null || v === "") return null;
  return /* @__PURE__ */ React.createElement(View, { style: s.row }, /* @__PURE__ */ React.createElement(Text, { style: [s.rowK, bold && s.bold], numberOfLines: 2 }, k), /* @__PURE__ */ React.createElement(
    Text,
    {
      style: [s.rowV, bold && s.bold, green && { color: colors.green }],
      numberOfLines: 2
    },
    v
  ));
};
function BillBlock({ o }) {
  const s = useThemedStyles(makeStyles);
  const b = o.bill;
  const label = o.type === "ride" ? "Ride fare" : o.type === "service" ? "Service charge" : "Item total";
  const delivery = o.type === "food" || o.type === "grocery";
  return /* @__PURE__ */ React.createElement(View, { style: s.panel }, /* @__PURE__ */ React.createElement(Row, { k: label, v: `\u20B9${b.subtotal}` }), b.visit > 0 && /* @__PURE__ */ React.createElement(Row, { k: "Visit fee", v: `\u20B9${b.visit}` }), delivery && /* @__PURE__ */ React.createElement(
    Row,
    {
      k: "Delivery fee",
      v: b.delivery ? `\u20B9${b.delivery}` : "FREE",
      green: !b.delivery
    }
  ), b.packaging > 0 && /* @__PURE__ */ React.createElement(Row, { k: "Packaging", v: `\u20B9${b.packaging}` }), b.platformFee > 0 && /* @__PURE__ */ React.createElement(Row, { k: "Platform fee", v: `\u20B9${b.platformFee}` }), b.discount > 0 && /* @__PURE__ */ React.createElement(Row, { k: `Coupon (${b.coupon})`, v: `-\u20B9${b.discount}`, green: true }), b.tax > 0 && /* @__PURE__ */ React.createElement(Row, { k: "Taxes", v: `\u20B9${b.tax}` }), b.tip > 0 && /* @__PURE__ */ React.createElement(Row, { k: "Delivery tip", v: `\u20B9${b.tip}` }), !!b.roundOff && /* @__PURE__ */ React.createElement(Row, { k: "Round off", v: `${b.roundOff < 0 ? "-" : ""}\u20B9${Math.abs(b.roundOff)}` }), /* @__PURE__ */ React.createElement(View, { style: s.hr }), /* @__PURE__ */ React.createElement(View, { style: s.totalStrip }, /* @__PURE__ */ React.createElement(Text, { style: s.totalLabel }, "Total"), /* @__PURE__ */ React.createElement(Text, { style: s.totalValue }, "\u20B9", b.total)));
}
export function OrderDetailScreen() {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const { params } = useRoute();
  const insets = useSafeAreaInsets();
  const dialog = useDialog();
  const toast = useToast();
  const { getOrder, rateOrder, loadOrder } = useOrders();
  const { add, clear, count } = useCart();
  const o = getOrder(params?.id);
  const menu = useAsync(o?.storeId && o.vertical === "qc" ? `menu:qc:${o.storeId}` : null, () => getMenu("qc", o.storeId), { enabled: !!o?.storeId && o?.vertical === "qc" });
  const byId = useMemo(() => new Map((menu.data?.dishes || []).map((d) => [d.id, d])), [menu.data]);
  const busy = useRef(false);
  const [reordering, setReordering] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    if (params?.id) {
      loadOrder(params.id, params.type).finally(() => alive && setLoaded(true));
    }
    return () => {
      alive = false;
    };
  }, [params?.id, params?.type, loadOrder]);
  if (!o) {
    if (!loaded && params?.id) {
      return /* @__PURE__ */ React.createElement(View, { style: { flex: 1, backgroundColor: colors.bg } }, /* @__PURE__ */ React.createElement(ScreenHeader, { title: "Order details" }), /* @__PURE__ */ React.createElement(View, { style: { padding: 16, gap: 12 } }, /* @__PURE__ */ React.createElement(Skeleton, { height: 80 }), /* @__PURE__ */ React.createElement(Skeleton, { height: 140 })));
    }
    return /* @__PURE__ */ React.createElement(NotFound, { title: "Order details" });
  }
  const reorder = async () => {
    if (busy.current) return;
    busy.current = true;
    setReordering(true);
    try {
      if (count > 0) {
        const ok = await dialog.confirm({
          title: "Replace your cart?",
          body: `Your cart has ${count} ${count === 1 ? "item" : "items"}. Reordering clears it and adds this order.`,
          confirmLabel: "Replace cart",
          cancelLabel: "Keep my cart",
          destructive: true
        });
        if (!ok) return;
      }
      clear();
      for (const i of o.items ?? []) {
        const line = {
          id: lineId(i),
          itemId: i.itemId,
          variantId: i.variantId,
          addonIds: i.addonIds,
          name: i.name,
          price: i.price,
          image: i.image,
          source: o.type,
          vertical: o.vertical,
          shop: o.title,
          storeId: o.storeId
        };
        for (let n2 = 0; n2 < i.qty; n2 += 1) {
          await add(line);
        }
      }
      nav.navigate("Cart");
    } catch (e) {
      toast.show(e?.message || "Could not add these items to your cart.", {
        tone: "error"
      });
    } finally {
      busy.current = false;
      setReordering(false);
    }
  };
  const rate = async (r) => {
    try {
      await rateOrder(o.id, r);
    } catch (e) {
      toast.show(e?.message || "Could not save your rating.", { tone: "error" });
    }
  };
  const reorderable = o.type === "food" || o.type === "grocery";
  const tone = statusColor(o, colors);
  const TypeIcon = TYPE_ICON[o.type] ?? Package;
  const StatusIcon = o.status === "cancelled" ? XCircle : o.status === "completed" ? Check : Clock;
  const n = itemCount(o);
  const showFooter = o.status === "active" || reorderable && o.status !== "active";
  if (o.type === "ride" && !o.isParcel && o.status === "completed") {
    return /* @__PURE__ */ React.createElement(RideCompletedScreen, { o, onRate: rate });
  }
  return /* @__PURE__ */ React.createElement(View, { style: { flex: 1, backgroundColor: colors.bg } }, /* @__PURE__ */ React.createElement(ScreenHeader, { title: "Order details" }), /* @__PURE__ */ React.createElement(
    ScrollView,
    {
      showsVerticalScrollIndicator: false,
      contentContainerStyle: { padding: 16, paddingBottom: insets.bottom + (showFooter ? 110 : 30) }
    },
    /* @__PURE__ */ React.createElement(View, { style: s.dHero }, /* @__PURE__ */ React.createElement(View, { style: [s.dHeroIcon, { backgroundColor: tone + "1A" }] }, /* @__PURE__ */ React.createElement(StatusIcon, { size: 26, color: tone, strokeWidth: 2.6 })), /* @__PURE__ */ React.createElement(Text, { style: [s.dHeroStatus, { color: tone }] }, statusText(o)), /* @__PURE__ */ React.createElement(Text, { style: s.dHeroTitle, numberOfLines: 2 }, o.title), /* @__PURE__ */ React.createElement(View, { style: s.dMetaRow }, /* @__PURE__ */ React.createElement(View, { style: s.dMeta }, /* @__PURE__ */ React.createElement(Hash, { size: 12, color: colors.textSecondary }), /* @__PURE__ */ React.createElement(Text, { style: s.dMetaText }, o.code || o.id)), /* @__PURE__ */ React.createElement(View, { style: s.dMeta }, /* @__PURE__ */ React.createElement(TypeIcon, { size: 12, color: colors.textSecondary }), /* @__PURE__ */ React.createElement(Text, { style: s.dMetaText }, KIND_LABEL[o.type] ?? "Order")), /* @__PURE__ */ React.createElement(View, { style: s.dMeta }, /* @__PURE__ */ React.createElement(Clock, { size: 12, color: colors.textSecondary }), /* @__PURE__ */ React.createElement(Text, { style: s.dMetaText }, when(o.createdAt))))),
    o.type !== "ride" && /* @__PURE__ */ React.createElement(Section, { title: n > 0 ? `Items (${n})` : "Items" }, /* @__PURE__ */ React.createElement(View, { style: s.panel }, (o.items ?? []).map((i, idx) => /* @__PURE__ */ React.createElement(View, { key: i.id, style: [s.itemRow, idx > 0 && s.itemRowLine] }, /* @__PURE__ */ React.createElement(ItemThumb, { uri: i.image || byId.get(i.itemId)?.image, type: o.type, style: s.dImg }), /* @__PURE__ */ React.createElement(View, { style: { flex: 1, marginLeft: 12 } }, /* @__PURE__ */ React.createElement(Text, { style: s.name, numberOfLines: 2 }, i.name), byId.get(i.itemId)?.unit ? /* @__PURE__ */ React.createElement(Text, { style: s.muted }, byId.get(i.itemId).unit) : null, /* @__PURE__ */ React.createElement(Text, { style: s.muted }, i.qty, " \xD7 \u20B9", i.price)), /* @__PURE__ */ React.createElement(Text, { style: s.name }, "\u20B9", Math.round(i.qty * i.price * 100) / 100))))),
    /* @__PURE__ */ React.createElement(Section, { title: o.type === "ride" ? "Trip" : "Delivery address" }, /* @__PURE__ */ React.createElement(View, { style: [s.panel, { flexDirection: "row" }] }, /* @__PURE__ */ React.createElement(View, { style: s.dPin }, /* @__PURE__ */ React.createElement(MapPin, { size: 16, color: colors.primary })), /* @__PURE__ */ React.createElement(View, { style: { flex: 1, marginLeft: 12 } }, o.type === "ride" ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Text, { style: s.muted }, "From ", o.extra?.pickup), /* @__PURE__ */ React.createElement(Text, { style: s.name }, "To ", o.extra?.drop)) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Text, { style: s.name }, o.address?.label ?? "Delivery address"), !!o.address && /* @__PURE__ */ React.createElement(Text, { style: s.muted }, formatAddress(o.address)), !!o.note && /* @__PURE__ */ React.createElement(Text, { style: s.muted }, "Note: ", o.note))))),
    /* @__PURE__ */ React.createElement(Section, { title: "Bill details" }, /* @__PURE__ */ React.createElement(BillBlock, { o }), /* @__PURE__ */ React.createElement(View, { style: [s.panel, s.dPay] }, /* @__PURE__ */ React.createElement(View, { style: s.dPin }, /* @__PURE__ */ React.createElement(Wallet, { size: 16, color: colors.primary })), /* @__PURE__ */ React.createElement(View, { style: { flex: 1, marginLeft: 12 } }, /* @__PURE__ */ React.createElement(Text, { style: s.name }, cashLabel(o)), /* @__PURE__ */ React.createElement(Text, { style: s.muted }, payStatus(o))))),
    o.status === "completed" && /* @__PURE__ */ React.createElement(RateBlock, { o, onRate: rate }),
    /* @__PURE__ */ React.createElement(Press, { onPress: () => nav.navigate("Help"), style: s.linkRow, accessibilityRole: "button" }, /* @__PURE__ */ React.createElement(HelpCircle, { size: 16, color: colors.primary }), /* @__PURE__ */ React.createElement(Text, { style: s.link }, "Need help with this order?"), /* @__PURE__ */ React.createElement(ChevronRight, { size: 16, color: colors.primary }))
  ), showFooter ? /* @__PURE__ */ React.createElement(View, { style: [s.dFooter, { paddingBottom: Math.max(insets.bottom, 12) + 4 }] }, o.status === "active" ? /* @__PURE__ */ React.createElement(
    GoldButton,
    {
      title: "Track order",
      onPress: () => nav.navigate("OrderTracking", { id: o.id, type: o.type })
    }
  ) : /* @__PURE__ */ React.createElement(
    GoldButton,
    {
      title: reordering ? "Adding items..." : "Reorder",
      onPress: reorder,
      disabled: reordering
    }
  )) : null);
}
const makeStyles = (colors) => StyleSheet.create({
  filters: { marginTop: 14, gap: 10 },
  filterRow: { gap: 8, paddingRight: 8 },
  fChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  fChipSm: { minHeight: 36, paddingHorizontal: 12 },
  fChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  fChipText: { fontSize: 13, fontWeight: "600", color: colors.text },
  fCount: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.chipBg },
  fCountOn: { backgroundColor: "rgba(255,255,255,0.25)" },
  fCountText: { fontSize: 11, fontWeight: "700", color: colors.textSecondary },
  emptyHalo: { width: 112, height: 112, borderRadius: 56, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  oCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 14, marginTop: 12, borderWidth: 1, borderColor: colors.borderLight, ...shadow },
  oHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  oTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  oStack: { flexDirection: "row", alignItems: "center" },
  oMore: { alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  oMoreText: { fontSize: 13, fontWeight: "800", color: colors.primary },
  thumbNone: { alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  oThumb: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.chipBg, borderWidth: 2, borderColor: colors.surface },
  oThumbIcon: { alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryLight },
  oMid: { flex: 1 },
  oKind: { flexDirection: "row", alignItems: "center", gap: 4 },
  oKindText: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.4, textTransform: "uppercase" },
  oTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  oItems: { fontSize: 12, color: colors.textSecondary, marginTop: 3, lineHeight: 17 },
  oPill: { flexDirection: "row", alignItems: "center", gap: 5, maxWidth: 120, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.pill },
  oPillDot: { width: 6, height: 6, borderRadius: 3 },
  oPillText: { fontSize: 11, fontWeight: "700", flexShrink: 1 },
  oDivider: { height: 1, backgroundColor: colors.borderLight, marginVertical: 12 },
  oBottom: { flexDirection: "row", alignItems: "center" },
  oWhen: { fontSize: 12, color: colors.textSecondary, fontWeight: "500" },
  oTotal: { fontSize: 17, fontWeight: "800", color: colors.text, marginTop: 2 },
  oCta: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.primaryLight },
  oCtaText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  dHero: { backgroundColor: colors.surface, borderRadius: 24, padding: 20, alignItems: "center", borderWidth: 1, borderColor: colors.borderLight, ...shadow },
  dHeroIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  dHeroStatus: { fontSize: 15, fontWeight: "800", marginTop: 10 },
  dHeroTitle: { fontSize: 20, fontWeight: "800", color: colors.text, marginTop: 4, textAlign: "center" },
  dMetaRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 14 },
  dMeta: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.chipBg },
  dMetaText: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  dImg: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.chipBg },
  dPin: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" },
  dPay: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  itemRowLine: { borderTopWidth: 1, borderTopColor: colors.borderLight },
  totalStrip: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.primaryLight, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12 },
  totalLabel: { fontSize: 14, fontWeight: "700", color: colors.primary },
  totalValue: { fontSize: 20, fontWeight: "800", color: colors.primary },
  dFooter: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, ...shadow },
  h: { fontSize: 18, fontWeight: "600", color: colors.text, marginTop: 12 },
  name: { fontSize: 14, fontWeight: "600", color: colors.text },
  muted: { fontSize: 12, color: colors.muted, marginTop: 2 },
  bold: { color: colors.text, fontWeight: "600" },
  status: { fontSize: 12, fontWeight: "600" },
  empty: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 24 },
  tabs: { flexDirection: "row", gap: 8, marginTop: 14, marginBottom: 4 },
  tabBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border
  },
  tabOn: { backgroundColor: colors.primary, borderColor: colors.blueBright },
  tabText: { fontSize: 13, fontWeight: "600", color: colors.text },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 12,
    marginTop: 10,
    ...shadow
  },
  typeIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.blueBright + "22",
    alignItems: "center",
    justifyContent: "center"
  },
  liveBack: { position: "absolute", left: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", ...shadow },
  liveSheet: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, ...shadow },
  liveHandle: { width: 44, height: 5, borderRadius: 3 },
  sheetGrab: { alignItems: "center", justifyContent: "center", minHeight: 28 },
  sheetPeek: { paddingHorizontal: 16, paddingBottom: 12, gap: 14 },
  sheetTitle: { fontSize: 20, fontWeight: "700", color: colors.text },
  sheetSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  sheetOtp: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 52, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.primaryLight },
  sheetOtpLabel: { flex: 1, fontSize: 13, fontWeight: "600", color: colors.primary },
  sheetOtpCode: { fontSize: 24, fontWeight: "800", letterSpacing: 5, color: colors.text },
  sheetDriver: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight },
  sheetAvatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  sheetPhoto: { position: "absolute", top: 0, left: 0, width: 56, height: 56 },
  sheetAvatarText: { color: colors.onPrimary, fontSize: 20, fontWeight: "700" },
  sheetNameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sheetName: { flexShrink: 1, fontSize: 16, fontWeight: "700", color: colors.text },
  sheetRate: { flexDirection: "row", alignItems: "center", gap: 3 },
  sheetRateText: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  sheetPlateRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  sheetPlate: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.sm, borderWidth: 1.5, borderColor: colors.text },
  sheetPlateText: { fontSize: 13, fontWeight: "700", letterSpacing: 0.8, color: colors.text },
  sheetVehicle: { flexShrink: 1, fontSize: 12, color: colors.textSecondary },
  sheetVehicleImg: { width: 60, height: 40, backgroundColor: "transparent" },
  sheetChat: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: colors.chipBg, borderWidth: 1, borderColor: colors.border },
  chatBadge: { position: "absolute", top: -4, right: -4, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" },
  chatBadgeText: { fontSize: 11, fontWeight: "800", color: colors.onPrimary },
  sheetCall: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: colors.green },
  sheetMore: { flexGrow: 0, flexShrink: 1 },
  sheetActions: { flexDirection: "row", gap: 10 },
  liveBody: { paddingHorizontal: 16, paddingBottom: 4, gap: 12 },
  liveTrip: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.borderLight },
  liveTripFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  liveFare: { fontSize: 18, fontWeight: "800", color: colors.text },
  busyHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  searchCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, ...shadow },
  searchTitle: { fontSize: 20, fontWeight: "700", color: colors.text },
  searchHead: { flexDirection: "row", alignItems: "center", gap: 16 },
  searchHeadTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  searchSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  spinner: { width: 44, height: 44, borderRadius: 22, borderWidth: 4, borderColor: colors.chipBg, borderTopColor: colors.primary },
  srchRow: { flexDirection: "row", alignItems: "center", marginTop: 16 },
  rideLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  rideName: { fontSize: 15, fontWeight: "700", color: colors.text },
  rideDivider: { width: 1, alignSelf: "stretch", marginHorizontal: 12, backgroundColor: colors.border },
  rideRight: { alignItems: "center", minWidth: 96 },
  tripBar: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 16, minHeight: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.chipBg },
  boostBox: { gap: 12, marginTop: 14, padding: 12, borderRadius: radius.lg, backgroundColor: colors.chipBg },
  boostTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  boostHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  boostRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rideLabel: { fontSize: 12, fontWeight: "700", letterSpacing: 0.8, color: colors.textSecondary },
  boostSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  searchTrack: { height: 8, borderRadius: 4, backgroundColor: colors.chipBg, overflow: "hidden", marginTop: 12 },
  searchSeg: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  payChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, minHeight: 32, borderRadius: radius.pill, backgroundColor: colors.chipBg },
  payChipText: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  tripLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, color: colors.textSecondary, marginBottom: 2 },
  fareLabel: { fontSize: 14, color: colors.textSecondary },
  fareValue: { fontSize: 28, fontWeight: "700", color: colors.text, marginTop: 2 },
  tripBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  tripBtnText: { fontSize: 14, fontWeight: "600", color: colors.text },
  boostChip: { flexGrow: 1, minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  boostChipText: { fontSize: 15, fontWeight: "700", color: colors.onPrimary },
  tripPanel: { marginTop: 14 },
  tripHead: { fontSize: 16, fontWeight: "700", color: colors.text, marginBottom: 10 },
  tripDot: { width: 12, height: 12, borderRadius: 6 },
  tripLine: { width: 2, flex: 1, marginVertical: 4, minHeight: 24 },
  tripPlace: { fontSize: 14, fontWeight: "500", color: colors.text },
  rideRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, marginTop: 10, ...shadow },
  rideImg: { width: 72, height: 52, borderRadius: radius.md, backgroundColor: colors.chipBg, alignItems: "center", justifyContent: "center" },
  rideWhen: { fontSize: 12, color: colors.textSecondary },
  rideRoute: { fontSize: 14, fontWeight: "600", color: colors.text, marginTop: 3 },
  rideFare: { fontSize: 16, fontWeight: "700", color: colors.text },
  rideStatus: { fontSize: 12, fontWeight: "600" },
  rcWash: { position: "absolute", top: 0, left: 0, right: 0, height: 340 },
  rcBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 },
  rcBack: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  rcBarTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  rcHero: { alignItems: "center", paddingTop: 0 },
  rcHalo: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.greenLight, alignItems: "center", justifyContent: "center" },
  rcDash: { position: "absolute", width: 12, height: 3, borderRadius: 2 },
  rcCheck: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.success, alignItems: "center", justifyContent: "center" },
  rcTitle: { fontSize: 17, fontWeight: "700", color: colors.text, marginTop: 10 },
  rcFare: { fontSize: 34, fontWeight: "800", color: colors.text },
  rcPaid: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, paddingHorizontal: 12, minHeight: 32, borderRadius: radius.pill, backgroundColor: colors.greenLight },
  rcPaidText: { fontSize: 12, fontWeight: "500", color: colors.text },
  rcStats: { flexDirection: "row", alignItems: "center", minHeight: 46, borderRadius: radius.xl, backgroundColor: colors.chipBg },
  rcStat: { flex: 0.8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 4 },
  rcStatWide: { flex: 1.6 },
  rcStatSep: { width: 1, height: 22, backgroundColor: colors.border },
  rcStatText: { flexShrink: 1, fontSize: 12, fontWeight: "600", color: colors.text },
  rcCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.borderLight },
  rcDriver: { flexDirection: "row", alignItems: "center", gap: 12 },
  rcAvatarWrap: { width: 52, height: 52 },
  rcAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  rcAvatarText: { color: colors.onPrimary, fontSize: 20, fontWeight: "700" },
  rcPhoto: { position: "absolute", top: 0, left: 0, width: 52, height: 52 },
  rcVehicleBadge: { position: "absolute", right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.text, borderWidth: 2, borderColor: colors.surface, alignItems: "center", justifyContent: "center" },
  rcName: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: colors.text },
  rcRateText: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  rcPlate: { alignSelf: "flex-start", marginTop: 5, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.md, backgroundColor: colors.chipBg, borderWidth: 1, borderColor: colors.border },
  rcPlateText: { fontSize: 12, fontWeight: "700", letterSpacing: 0.8, color: colors.text },
  rcCall: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.chipBg },
  rcHeadRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  rcHead: { fontSize: 13, fontWeight: "700", color: colors.textSecondary },
  rcDot: { width: 12, height: 12, borderRadius: 6 },
  rcPlace: { fontSize: 14, fontWeight: "600", color: colors.text },
  rcTotal: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 10, marginTop: 6, borderTopWidth: 1, borderTopColor: colors.borderLight },
  rcTotalK: { fontSize: 14, fontWeight: "700", color: colors.text },
  rcTotalV: { fontSize: 16, fontWeight: "800", color: colors.text },
  rcPay: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  rcPayText: { fontSize: 13, color: colors.textSecondary },
  rcRate: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: radius.lg, backgroundColor: colors.primaryLight },
  rcRateIcon: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  rcRateTitle: { fontSize: 13, fontWeight: "700", color: colors.text },
  rcRateSub: { fontSize: 10, color: colors.textSecondary, marginTop: 2 },
  rcStar: { width: 30, minHeight: 44, alignItems: "center", justifyContent: "center" },
  rcAgain: { minHeight: 48, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  rcAgainText: { fontSize: 15, fontWeight: "700", color: colors.onPrimary },
  rideBanner: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, ...shadow },
  rideBannerIcon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  rideBannerTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  rideBannerSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  rideBannerFare: { fontSize: 20, fontWeight: "700", color: colors.text },
  driverCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, ...shadow },
  driverTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  driverAvatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  driverAvatarText: { color: colors.onPrimary, fontSize: 22, fontWeight: "700" },
  driverName: { fontSize: 17, fontWeight: "700", color: colors.text },
  driverRate: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 },
  driverRateText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  plateRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderLight },
  plate: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.text },
  plateText: { fontSize: 15, fontWeight: "700", letterSpacing: 1, color: colors.text },
  plateSub: { flex: 1, fontSize: 13, color: colors.textSecondary },
  driverActions: { flexDirection: "row", gap: 10, marginTop: 14 },
  actionBtn: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  actionDanger: { borderColor: colors.danger },
  actionText: { fontSize: 14, fontWeight: "600", color: colors.text },
  trackList: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 },
  trackBack: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, ...shadow },
  hero: { borderRadius: radius.lg, padding: 16 },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  heroIcon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.22)" },
  heroLabel: { color: colors.onPrimary, opacity: 0.85, fontSize: 12, fontWeight: "600" },
  heroTitle: { color: colors.onPrimary, fontSize: 22, fontWeight: "700", marginTop: 10 },
  heroSub: { color: colors.onPrimary, opacity: 0.9, fontSize: 13, marginTop: 2 },
  heroSteps: { flexDirection: "row", gap: 4, marginTop: 14 },
  heroStep: { flex: 1, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.3)" },
  heroStepOn: { backgroundColor: colors.onPrimary },
  otp: {
    marginTop: 14,
    backgroundColor: colors.gold + "1A",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.gold + "66",
    alignItems: "center",
    padding: 14
  },
  otpLabel: { fontSize: 12, color: colors.muted, textAlign: "center" },
  otpCode: { fontSize: 32, fontWeight: "700", letterSpacing: 8, color: colors.text },
  partner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
    ...shadow
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center"
  },
  avatarText: { color: colors.onPrimary, fontSize: 20, fontWeight: "700" },
  call: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center"
  },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 16,
    ...shadow
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.border,
    alignItems: "center",
    justifyContent: "center"
  },
  dotOn: { backgroundColor: colors.green },
  dotNow: { backgroundColor: colors.primary, borderWidth: 4, borderColor: colors.primaryLight },
  bar: { width: 2, height: 22, backgroundColor: colors.border },
  barOn: { backgroundColor: colors.green },
  stepLabel: { fontSize: 14, color: colors.muted, marginLeft: 10, marginTop: 2 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4
  },
  rowK: { fontSize: 14, color: colors.textSecondary, flex: 1 },
  rowV: { fontSize: 14, color: colors.text, flex: 1, textAlign: "right" },
  hr: { height: 1, backgroundColor: colors.border, marginVertical: 6 },
  itemRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
    gap: 4
  },
  link: { color: colors.blueBright, fontWeight: "600", fontSize: 14 },
  cancel: {
    height: 50,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerLight,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20
  },
  cancelText: { color: colors.danger, fontWeight: "600", fontSize: 15 }
});
