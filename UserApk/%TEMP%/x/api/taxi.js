import { api, publicApi, qs, newIdempotencyKey } from "./client";
import { mapRide } from "./rideMapper";
import { assetUrl } from "./mappers";
import { API_URL } from "../config";
const pt = (p) => [p.lng, p.lat];
export async function listVehicleTypes(lat, lng) {
  const d = await publicApi(`/taxi/users/vehicle-types${qs({ lat, lng, transport_type: "taxi" })}`);
  return (d?.results || []).map((v) => ({
    id: String(v.id || v._id),
    name: v.name,
    desc: v.short_description || "",
    icon: v.icon_types || "car",
    seats: Number(v.capacity) || 0,
    image: assetUrl(v.image || v.map_icon)
  })).sort((a, b) => vehicleRank(a) - vehicleRank(b));
}
export async function listDeliveryVehicles(lat, lng) {
  const d = await publicApi(`/taxi/users/vehicle-types${qs({ lat, lng, transport_type: "delivery" })}`);
  return (d?.results || []).map((v) => ({
    id: String(v.id || v._id),
    name: v.name,
    desc: v.short_description || v.size || "",
    icon: v.icon_types || "truck",
    image: assetUrl(v.image || v.map_icon)
  }));
}
export async function listGoodsTypes() {
  const d = await publicApi("/taxi/users/goods-types");
  return (d?.results || []).map((g) => ({
    id: String(g.id || g._id),
    name: g.goods_type_name || g.name || "Parcel",
    slots: (g.weight_slots || []).map((w) => ({ id: String(w._id || w.id), label: w.label || `${w.min_kg}-${w.max_kg} kg`, price: Number(w.price) || 0 }))
  }));
}
export async function quoteParcel({ pickup, drop, vehicleTypeIds, goodsTypeId, weightSlotId }) {
  const d = await api("/taxi/rides/quote", {
    method: "POST",
    body: {
      pickup: pt(pickup),
      drop: pt(drop),
      vehicleTypeIds,
      transport_type: "delivery",
      ...goodsTypeId ? { goods: { goodsTypeId, ...weightSlotId ? { weightSlotId } : {} } } : {}
    }
  });
  const byVehicle = {};
  (d?.quotes || []).forEach((q) => {
    byVehicle[q.vehicleTypeId] = { available: q.available !== false, total: Number(q.payable ?? q.fare?.total) || 0, extra: Number(q.fare?.goodsExtra) || 0 };
  });
  return {
    zoneName: d?.zone?.name || "",
    distanceKm: Math.round((Number(d?.trip?.distanceMeters) || 0) / 100) / 10,
    minutes: Math.round(Number(d?.trip?.durationMinutes) || 0),
    byVehicle
  };
}
export async function bookParcel({ pickup, drop, pickupAddress, dropAddress, vehicleTypeId, paymentMethod, parcel }, key = newIdempotencyKey()) {
  const d = await api("/taxi/rides", {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: { serviceType: "parcel", transport_type: "delivery", pickup: pt(pickup), drop: pt(drop), pickupAddress, dropAddress, vehicleTypeId, paymentMethod, parcel }
  });
  return mapRide(d.ride);
}
const vehicleRank = (v) => {
  const k = `${v.icon} ${v.name}`.toLowerCase();
  if (/bike|moto|scooter/.test(k)) return 0;
  if (/auto|rickshaw/.test(k)) return 1;
  if (/premium|sedan|suv|luxury|prime/.test(k)) return 3;
  return 2;
};
export async function rideRoute({ pickup, drop }) {
  const d = await api("/taxi/rides/route", { method: "POST", body: { pickup: pt(pickup), drop: pt(drop) } });
  return { polyline: d?.polyline || "", distanceKm: d?.distanceKm ?? null, minutes: d?.durationMinutes ?? null };
}
export async function quoteRide({ pickup, drop, stops, vehicleTypeIds, promo }) {
  const d = await api("/taxi/rides/quote", {
    method: "POST",
    body: { pickup: pt(pickup), drop: pt(drop), ...stops?.length ? { stops: stops.map(pt) } : {}, vehicleTypeIds, ...promo ? { promo_code: promo } : {} }
  });
  const byVehicle = {};
  (d?.quotes || []).forEach((q) => {
    byVehicle[q.vehicleTypeId] = {
      available: q.available !== false,
      total: Number(q.payable ?? q.fare?.total) || 0,
      methods: q.allowedPaymentMethods || ["cash"],
      reason: q.reason || "",
      // how far the customer may move the price before booking (set by the admin): { suggested, min, max, step }, or null
      priceRange: q.priceRange && Number(q.priceRange.max) > Number(q.priceRange.min) ? {
        suggested: Number(q.priceRange.suggested),
        min: Number(q.priceRange.min),
        max: Number(q.priceRange.max),
        step: Math.max(1, Number(q.priceRange.step) || 10)
      } : null
    };
  });
  return {
    zoneName: d?.zone?.name || "",
    distanceKm: Math.round((Number(d?.trip?.distanceMeters) || 0) / 100) / 10,
    minutes: Math.round(Number(d?.trip?.durationMinutes) || 0),
    byVehicle
  };
}
export async function nearbyDrivers(point, vehicleTypeId) {
  const d = await api(`/taxi/rides/available-drivers${qs({ lat: point.lat, lng: point.lng, vehicleTypeId })}`);
  return {
    count: Number(d?.totalDrivers) || 0,
    etaMinutes: d?.closestDriverEtaMinutes ?? null,
    drivers: (d?.drivers || []).map((x) => ({ id: x.id, vehicleTypeId: x.vehicleTypeId || "", lat: x.location?.coordinates?.[1], lng: x.location?.coordinates?.[0] })).filter((x) => Number.isFinite(x.lat))
  };
}
export async function bookRide({ pickup, drop, stops, pickupAddress, dropAddress, vehicleTypeId, paymentMethod, promo, offeredFare }, key = newIdempotencyKey()) {
  const d = await api("/taxi/rides", {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: {
      pickup: pt(pickup),
      drop: pt(drop),
      ...stops?.length ? { stops: stops.map((s) => ({ ...{ lng: s.lng, lat: s.lat }, address: s.text || "" })) } : {},
      pickupAddress,
      dropAddress,
      vehicleTypeId,
      paymentMethod,
      ...promo ? { promo_code: promo } : {},
      ...offeredFare ? { offeredFare } : {}
    }
  });
  return mapRide(d.ride);
}
export async function boostRide(id, amount) {
  const d = await api(`/taxi/rides/${id}/boost`, { method: "POST", body: { amount } });
  return mapRide(d.ride);
}
export async function activeRide() {
  try {
    const d = await api("/taxi/rides/active/me");
    return d ? mapRide(d.ride || d) : null;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}
export async function listRides() {
  const d = await api("/taxi/rides?limit=50");
  return (d?.results || []).map(mapRide);
}
export async function getRide(id) {
  const d = await api(`/taxi/rides/${id}`);
  return mapRide(d?.ride || d);
}
export async function shareRide(id, hours = 4) {
  const d = await api("/taxi/safety/trip/share", { method: "POST", body: { rideId: id, hours } });
  return { url: `${API_URL}/taxi/safety/track/${d.token}`, expiresAt: d.expiresAt };
}
export async function listCancelReasons() {
  try {
    const d = await publicApi("/taxi/cancel-reasons?userType=user");
    return (d?.results || []).map((r) => String(r.reason || "").trim()).filter(Boolean);
  } catch {
    return [];
  }
}
export async function cancelRide(id, reason) {
  const d = await api(`/taxi/rides/${id}/cancel`, { method: "PATCH", body: { reason: reason || "Cancelled by passenger" } });
  return { order: mapRide(d?.ride || d), refund: null, charges: null };
}
export const rateRide = (id, rating) => api(`/taxi/rides/${id}/feedback`, { method: "PATCH", body: { rating } });
