import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Menu,
  Search,
  User,
  ChevronDown,
  ChevronRight,
  LogOut,
  Settings,
  FileText,
  Package,
  Users,
  AlertCircle,
  ArrowRight,
  Building2,
  Utensils,
  UtensilsCrossed,
  ShoppingBasket,
  Grid,
  PlusCircle,
  Bell,
  BellOff,
  Sparkles,
  SlidersHorizontal,
  Car,
  Truck,
  Globe,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  Clock,
  X,
  Compass,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@food/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@food/components/ui/dropdown-menu";
import { Input } from "@food/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@food/components/ui/popover";
import quickSpicyLogo from "@food/assets/super-app-logo.png";
import { adminAPI } from "@food/api";
import ConfirmModal from "@/core/components/confirm/ConfirmModal";
import { clearModuleAuth } from "@food/utils/auth";
import { getCachedSettings, loadBusinessSettings } from "@food/utils/businessSettings";
import useAdminNotifications from "@food/hooks/useAdminNotifications";
import useAdminPush, { removeAdminPushToken } from "@food/hooks/useAdminPush";

const debugWarn = (...args) => {};
const debugError = (...args) => {};

// Route details helper: maps current path to active module and clean page title
function getAdminRouteDetails(pathname) {
  const path = (pathname || "").toLowerCase();

  // 1. Detect Active Module
  let module = {
    name: "Food Admin",
    shortName: "Food",
    icon: UtensilsCrossed,
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200/80",
    iconColor: "text-amber-600",
  };

  if (path.includes("/master")) {
    module = {
      name: "Master Control",
      shortName: "Master",
      icon: Sparkles,
      badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
      iconColor: "text-indigo-600",
    };
  } else if (path.includes("/quick-commerce")) {
    module = {
      name: "Quick Commerce Admin",
      shortName: "Quick",
      icon: ShoppingBasket,
      badgeColor: "bg-violet-50 text-violet-700 border-violet-200/80",
      iconColor: "text-violet-600",
    };
  } else if (path.includes("/taxi")) {
    module = {
      name: "Taxi Admin",
      shortName: "Taxi",
      icon: Car,
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
      iconColor: "text-emerald-600",
    };
  } else if (path.includes("/delivery")) {
    module = {
      name: "Delivery Fleet",
      shortName: "Delivery",
      icon: Truck,
      badgeColor: "bg-blue-50 text-blue-700 border-blue-200/80",
      iconColor: "text-blue-600",
    };
  }

  // 2. High-frequency route titles
  const routeMap = {
    "/admin": "Overview Dashboard",
    "/admin/food": "Overview Dashboard",
    "/admin/food/home": "Overview Dashboard",
    "/admin/food/dashboard": "Overview Dashboard",
    "/admin/food/orders": "Order Management",
    "/admin/food/orders/all": "All Orders",
    "/admin/food/orders/pending": "Pending Orders",
    "/admin/food/orders/scheduled": "Scheduled Orders",
    "/admin/food/orders/confirmed": "Confirmed Orders",
    "/admin/food/orders/processing": "Processing Orders",
    "/admin/food/orders/delivered": "Delivered Orders",
    "/admin/food/orders/refunded": "Refunded Orders",
    "/admin/food/orders/canceled": "Canceled Orders",
    "/admin/food/restaurants": "Restaurants Directory",
    "/admin/food/restaurants/add": "Add Restaurant",
    "/admin/food/restaurants/joining-request": "Joining Requests",
    "/admin/food/restaurants/commission": "Restaurant Commission",
    "/admin/food/outlets": "Outlets",
    "/admin/food/outlets/add": "Add Outlet",
    "/admin/food/outlets/documents": "Outlet Documents",
    "/admin/food/restaurants/document-reviews": "Restaurant Documents",
    "/admin/food/restaurants/reviews": "Restaurant Reviews",
    "/admin/food/foods": "Menu Items",
    "/admin/food/food-approval": "Food Approval Requests",
    "/admin/food/store-99": "Store 99",
    "/admin/food/combos": "Combos",
    "/admin/food/categories": "Food Categories",
    "/admin/food/addons": "Menu Addons",
    "/admin/food/campaigns": "Marketing Campaigns",
    "/admin/food/coupons": "Coupon Codes",
    "/admin/food/cashback": "Cashback Offers",
    "/admin/food/banners": "Promotional Banners",
    "/admin/food/customers": "Customer Management",
    "/admin/food/support-tickets": "Support Tickets",
    "/admin/food/deliveryman": "Delivery Fleet",
    "/admin/food/delivery-partners/join-request": "Delivery Join Requests",
    "/admin/food/fee-settings": "Fee & Charges Setup",
    "/admin/food/zone-setup": "Zone & Area Setup",
    "/admin/food/settings": "Food Portal Settings",
    "/admin/food/profile": "Admin Profile",
    "/admin/food/notifications": "Notifications Center",
    "/admin/food/transaction-report": "Financial Reports",

    // Master Routes
    "/admin/master": "Master Overview",
    "/admin/master/platform-settings": "Platform Configuration",
    "/admin/master/tickets": "Universal Support Tickets",
    "/admin/master/emergency": "Emergency SOS Center",
    "/admin/master/reviews": "Universal Reviews",
    "/admin/master/faqs": "Knowledge Base & FAQs",
    "/admin/master/delivery-earnings": "Delivery Fleet Earnings",
    "/admin/master/promotions": "Promotions & Ceilings",
    "/admin/master/order-batching": "Order Batching Rules",
    "/admin/master/enquiries": "Contact & Inquiries",
    "/admin/master/safety": "Safety & Compliance",
    "/admin/master/admins": "Sub-Admin Roles & Accounts",

    // Taxi Routes
    "/taxi/admin/dashboard": "Taxi Dashboard",
    "/taxi/admin/drivers": "Driver Fleet",
    "/taxi/admin/trips": "Trips & Rides",
    "/taxi/admin/earnings": "Fleet Earnings",
    "/taxi/admin/settings": "Taxi Settings",
  };

  const cleanPath = path.replace(/\/+$/, "");
  let pageTitle = routeMap[cleanPath];

  if (!pageTitle) {
    const matchingKey = Object.keys(routeMap)
      .filter((k) => cleanPath.startsWith(k))
      .sort((a, b) => b.length - a.length)[0];

    if (matchingKey) {
      pageTitle = routeMap[matchingKey];
    } else {
      const lastSegment = cleanPath.split("/").filter(Boolean).pop() || "Dashboard";
      pageTitle = lastSegment
        .replace(/[-_]/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  return { module, pageTitle };
}

export default function AdminNavbar({ onMenuClick, isSidebarCollapsed = false }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [searchOpen, setSearchOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("all");
  const [searchResults, setSearchResults] = useState([]);
  const [recentSearches, setRecentSearches] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [adminData, setAdminData] = useState(null);
  const [businessSettings, setBusinessSettings] = useState(() => getCachedSettings() || null);
  const searchInputRef = useRef(null);

  const {
    items: adminNotifications = [],
    unreadCount,
    clearAll: clearAllNotifications,
    dismissOne: dismissNotification,
  } = useAdminNotifications();
  const { status: pushStatus, enable: enablePush } = useAdminPush();

  const { module, pageTitle } = useMemo(
    () => getAdminRouteDetails(location.pathname),
    [location.pathname]
  );

  // Load business settings
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const cached = getCachedSettings();
        if (cached) {
          setBusinessSettings(cached);
        } else {
          const settings = await loadBusinessSettings();
          if (settings) {
            setBusinessSettings(settings);
          }
        }
      } catch (error) {
        debugError("Error loading settings:", error);
      }
    };
    loadSettings();

    const handleSettingsUpdate = () => {
      const settings = getCachedSettings();
      if (settings) {
        setBusinessSettings(settings);
      }
    };
    window.addEventListener("businessSettingsUpdated", handleSettingsUpdate);
    return () => window.removeEventListener("businessSettingsUpdated", handleSettingsUpdate);
  }, []);

  // Load recent searches from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("admin_recent_searches");
    if (saved) {
      try {
        setRecentSearches(JSON.parse(saved));
      } catch {
        setRecentSearches([]);
      }
    }
  }, []);

  // Universal Search logic with debounce
  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      if (searchQuery.trim().length > 1) {
        setIsSearching(true);
        try {
          const response = await adminAPI.globalSearch(searchQuery);
          if (response?.data?.success) {
            setSearchResults(response.data.data || []);
          }
        } catch (error) {
          debugError("Error searching:", error);
          setSearchResults([]);
        } finally {
          setIsSearching(false);
        }
      } else {
        setSearchResults([]);
      }
    }, 280);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  // Group search results by type & filter by selected category
  const filteredAndGroupedResults = useMemo(() => {
    const filtered = searchResults.filter((res) => {
      if (searchCategory === "all") return true;
      const type = (res.type || "").toLowerCase();
      if (searchCategory === "orders") return type.includes("order");
      if (searchCategory === "users") return type.includes("user") || type.includes("customer");
      if (searchCategory === "restaurants") return type.includes("restaurant");
      if (searchCategory === "products") return type.includes("product") || type.includes("food");
      return true;
    });

    const groups = {};
    filtered.forEach((res) => {
      const type = res.type || "Other";
      if (!groups[type]) groups[type] = [];
      groups[type].push(res);
    });
    return groups;
  }, [searchResults, searchCategory]);

  const handleResultClick = (result) => {
    if (!result?.path) return;
    const title = result.title || searchQuery;
    const updatedRecent = [
      title,
      ...recentSearches.filter((s) => s !== title),
    ].slice(0, 6);
    setRecentSearches(updatedRecent);
    localStorage.setItem("admin_recent_searches", JSON.stringify(updatedRecent));

    setSearchOpen(false);
    setSearchQuery("");
    navigate(result.path);
  };

  const handleRecentClick = (term) => {
    setSearchQuery(term);
  };

  const clearRecent = () => {
    setRecentSearches([]);
    localStorage.removeItem("admin_recent_searches");
  };

  // Load admin data from localStorage
  useEffect(() => {
    const loadAdminData = () => {
      try {
        const adminUserStr = localStorage.getItem("admin_user");
        if (adminUserStr) {
          const adminUser = JSON.parse(adminUserStr);
          setAdminData(adminUser);
        }
      } catch (error) {
        debugError("Error loading admin data:", error);
      }
    };

    loadAdminData();
    window.addEventListener("adminAuthChanged", loadAdminData);
    return () => window.removeEventListener("adminAuthChanged", loadAdminData);
  }, []);

  // Keyboard shortcut for search (Ctrl+K or Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === "Escape" && searchOpen) {
        setSearchOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [searchOpen]);

  // Focus search input when modal opens
  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [searchOpen]);

  // Handle logout
  const handleLogout = async () => {
    if (loggingOut) return; // a second tap while the first is still signing out
    setLoggingOut(true);
    try {
      await removeAdminPushToken();
      try {
        await adminAPI.logout();
      } catch (apiError) {
        debugWarn("Logout API call failed, continuing with local cleanup:", apiError);
      }

      clearModuleAuth("admin");
      localStorage.removeItem("admin_accessToken");
      localStorage.removeItem("admin_authenticated");
      localStorage.removeItem("admin_user");
      localStorage.removeItem("admin_access");
      localStorage.removeItem("admin_sidebar_state");
      localStorage.removeItem("admin_recent_searches");
      sessionStorage.removeItem("adminAuthData");
      window.dispatchEvent(new Event("adminAuthChanged"));
      navigate("/admin/login", { replace: true });
    } catch (error) {
      debugError("Error during logout:", error);
      clearModuleAuth("admin");
      localStorage.removeItem("admin_accessToken");
      localStorage.removeItem("admin_authenticated");
      localStorage.removeItem("admin_user");
      localStorage.removeItem("admin_access");
      localStorage.removeItem("admin_sidebar_state");
      localStorage.removeItem("admin_recent_searches");
      sessionStorage.removeItem("adminAuthData");
      window.dispatchEvent(new Event("adminAuthChanged"));
      navigate("/admin/login", { replace: true });
    }
  };

  const notificationCount = typeof unreadCount === "number" ? unreadCount : adminNotifications.length;

  const openNotificationsPage = () => {
    setNotificationsOpen(false);
    navigate("/admin/food/notifications");
  };

  const handleNotificationItemClick = (item) => {
    setNotificationsOpen(false);
    if (item?.id && dismissNotification) {
      dismissNotification(item.id);
    }
    if (item?.path) {
      navigate(item.path);
    } else {
      navigate("/admin/food/notifications");
    }
  };

  const getNotificationCategoryIcon = (category, type) => {
    const cat = (category || "").toLowerCase();
    if (cat.includes("restaurant")) return <Building2 className="w-4 h-4 text-amber-600" />;
    if (cat.includes("delivery")) return <Truck className="w-4 h-4 text-blue-600" />;
    if (cat.includes("food")) return <Utensils className="w-4 h-4 text-orange-600" />;
    if (cat.includes("ticket") || cat.includes("support")) return <AlertCircle className="w-4 h-4 text-purple-600" />;
    return <Bell className="w-4 h-4 text-indigo-600" />;
  };

  const ModuleIcon = module.icon;

  const adminInitials = useMemo(() => {
    if (!adminData?.name) return "AD";
    return adminData.name
      .split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .substring(0, 2);
  }, [adminData?.name]);

  const companyLogoUrl = businessSettings?.logo?.url || quickSpicyLogo;
  const companyName = businessSettings?.companyName || "SuperApp";

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_3px_0_rgba(0,0,0,0.02)] transition-all">
        <div className="flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 h-16">
          
          {/* Left Section: Mobile Menu & Breadcrumbs / Context */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            {/* Mobile Hamburger Trigger */}
            <button
              onClick={onMenuClick}
              className="lg:hidden h-9.5 w-9.5 flex items-center justify-center rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200/80 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20"
              aria-label="Toggle navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Mobile Brand (When Sidebar is Hidden) */}
            <div className="flex lg:hidden items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-indigo-50/80 border border-indigo-100 flex items-center justify-center p-1 overflow-hidden shrink-0">
                <img
                  src={companyLogoUrl}
                  alt={companyName}
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    e.currentTarget.src = quickSpicyLogo;
                  }}
                />
              </div>
              <span className="text-sm font-bold text-slate-900 truncate max-w-[110px] sm:max-w-[160px]">
                {companyName}
              </span>
            </div>

            {/* Desktop Brand (Only when sidebar is collapsed to 80px) */}
            {isSidebarCollapsed && (
              <div className="hidden lg:flex items-center gap-2.5 pr-3 border-r border-slate-200">
                <div className="h-8 w-8 rounded-lg bg-indigo-50 border border-indigo-100/80 flex items-center justify-center p-1 overflow-hidden shadow-2xs">
                  <img
                    src={companyLogoUrl}
                    alt={companyName}
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      e.currentTarget.src = quickSpicyLogo;
                    }}
                  />
                </div>
                <span className="text-xs font-bold text-slate-800 tracking-tight">
                  {companyName}
                </span>
              </div>
            )}

            {/* Desktop Context & Breadcrumb Navigation */}
            <div className="hidden lg:flex items-center gap-2 min-w-0">
              {/* Module Pill */}
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border shadow-2xs transition-colors shrink-0 ${module.badgeColor}`}
              >
                <ModuleIcon className={`w-3.5 h-3.5 ${module.iconColor}`} />
                <span>{module.name}</span>
              </div>

              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />

              {/* Active Page Title */}
              <h1 className="text-sm font-semibold text-slate-800 tracking-tight truncate max-w-[220px] xl:max-w-xs">
                {pageTitle}
              </h1>
            </div>
          </div>

          {/* Center Section: Spotlight Universal Search Pill */}
          <div className="flex-1 flex justify-center max-w-sm sm:max-w-md mx-1 sm:mx-4">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Universal search (Ctrl + K)"
              className="group flex items-center justify-between w-full h-9.5 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-slate-100/70 hover:bg-white text-slate-500 hover:text-slate-800 border border-slate-200/80 hover:border-slate-300 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Search className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors shrink-0" />
                <span className="text-xs sm:text-sm text-slate-400 group-hover:text-slate-600 truncate">
                  Search orders, users, restaurants...
                </span>
              </div>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-400 group-hover:text-slate-600 bg-white border border-slate-200/90 rounded-md shadow-2xs shrink-0">
                <span className="text-[11px] leading-none">⌘</span>K
              </kbd>
            </button>
          </div>

          {/* Right Section: Status, Live Store, Notifications & Admin Menu */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Live System Beacon (Desktop only) */}
            <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-semibold">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span>Live System</span>
            </div>

            {/* Quick Live App / Store Preview Link */}
            <a
              href="/food/user"
              target="_blank"
              rel="noopener noreferrer"
              title="Open customer app in a new tab"
              className="hidden md:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-xs font-medium text-slate-600 hover:text-indigo-600 bg-slate-50 hover:bg-indigo-50/60 border border-slate-200/80 hover:border-indigo-200/80 shadow-2xs transition-all"
            >
              <Globe className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600" />
              <span>Live App</span>
              <ExternalLink className="w-3 h-3 opacity-60" />
            </a>

            {pushStatus === "prompt" && (
              <button
                type="button"
                onClick={enablePush}
                title="Get a phone/browser alert when a restaurant request is waiting for you"
                className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 shadow-2xs transition-all"
              >
                <Bell className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Enable notifications</span>
              </button>
            )}

            {/* Notifications Popover */}
            <Popover open={notificationsOpen} onOpenChange={setNotificationsOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="relative h-9.5 w-9.5 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 shadow-2xs flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                  aria-label={notificationCount > 0 ? `${notificationCount} unread notifications` : "Notifications"}
                >
                  <Bell className="w-4.5 h-4.5" />
                  {notificationCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center px-1 ring-2 ring-white shadow-2xs animate-pulse">
                      {notificationCount > 9 ? "9+" : notificationCount}
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent
                className="w-88 sm:w-96 p-0 mt-2 border border-slate-200/90 shadow-2xl rounded-2xl overflow-hidden bg-white z-50 animate-in fade-in-0 zoom-in-95 duration-150"
                align="end"
              >
                <div className="bg-white">
                  {/* Notifications Header */}
                  <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-1 rounded-md bg-indigo-50 text-indigo-600">
                        <Bell className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-sm font-semibold text-slate-900">Notifications</span>
                      {notificationCount > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                          {notificationCount} new
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {notificationCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (clearAllNotifications) clearAllNotifications();
                          }}
                          className="text-[11px] font-medium text-slate-500 hover:text-slate-700 transition-colors"
                        >
                          Clear all
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openNotificationsPage}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-0.5"
                      >
                        <span>View all</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Notifications List */}
                  <div className="max-h-84 overflow-y-auto divide-y divide-slate-100">
                    {adminNotifications.length === 0 ? (
                      <div className="px-6 py-12 text-center flex flex-col items-center justify-center gap-2">
                        <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-1">
                          <BellOff className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-semibold text-slate-800">All caught up!</p>
                        <p className="text-xs text-slate-500 max-w-xs">
                          There are no pending approvals or support alerts at this moment.
                        </p>
                      </div>
                    ) : (
                      adminNotifications.slice(0, 8).map((item) => (
                        <button
                          key={item?.id}
                          type="button"
                          onClick={() => handleNotificationItemClick(item)}
                          className="w-full text-left p-3.5 hover:bg-slate-50/80 transition-colors flex items-start gap-3 group"
                        >
                          <div className="p-2 rounded-xl bg-slate-100 group-hover:bg-white group-hover:shadow-2xs transition-all shrink-0 mt-0.5 border border-slate-200/60">
                            {getNotificationCategoryIcon(item?.category, item?.type)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {item?.title || "System Alert"}
                              </p>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {item?.timeLabel || "Now"}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                              {item?.message || "-"}
                            </p>
                            {item?.metaLabel && (
                              <p className="text-[10px] text-slate-400 mt-1 truncate">
                                {item.metaLabel}
                              </p>
                            )}
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  {/* Popover Footer */}
                  {adminNotifications.length > 0 && (
                    <div className="p-2.5 bg-slate-50/90 border-t border-slate-100 text-center">
                      <button
                        type="button"
                        onClick={openNotificationsPage}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 w-full py-1 text-center"
                      >
                        Open Notification Center →
                      </button>
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>

            {/* Subtle Vertical Divider */}
            <div className="h-6 w-px bg-slate-200 hidden sm:block mx-0.5" />

            {/* User Profile Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="group flex items-center gap-2 pl-1 sm:pl-1.5 pr-1.5 sm:pr-2.5 py-1 rounded-xl border border-transparent hover:border-slate-200 hover:bg-slate-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 transition-all cursor-pointer"
                  aria-label="Account menu"
                >
                  <div className="relative">
                    <div className="w-8.5 h-8.5 rounded-xl bg-gradient-to-tr from-slate-900 via-indigo-950 to-indigo-800 text-white flex items-center justify-center overflow-hidden text-xs font-bold shadow-2xs ring-1 ring-slate-200/80">
                      {adminData?.profileImage?.trim() ? (
                        <img
                          src={adminData.profileImage}
                          alt={adminData?.name || "Admin"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        adminInitials
                      )}
                    </div>
                    {/* Active Online Status Beacon */}
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"></span>
                  </div>

                  <div className="hidden md:block text-left leading-tight">
                    <p className="text-xs font-semibold text-slate-800 max-w-[125px] truncate">
                      {adminData?.name || "Admin User"}
                    </p>
                    <span className="text-[10px] font-medium text-indigo-600 bg-indigo-50 px-1 py-0.2 rounded">
                      {({ subadmin: "Sub-admin", food_superadmin: "Food Super Admin", taxi_superadmin: "Taxi Super Admin" })[adminData?.adminLevel] || "Super Admin"}
                    </span>
                  </div>

                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 group-hover:translate-y-0.5 transition-all hidden md:block" />
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                className="w-72 mt-2 p-1.5 bg-white border border-slate-200/90 rounded-2xl shadow-2xl z-50 text-slate-900 animate-in fade-in-0 zoom-in-95 duration-150"
              >
                {/* Hero User Card */}
                <div className="p-3.5 bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white rounded-xl mb-1.5 shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-white/10 ring-1 ring-white/20 flex items-center justify-center overflow-hidden shrink-0">
                      {adminData?.profileImage?.trim() ? (
                        <img
                          src={adminData.profileImage}
                          alt={adminData.name || "Admin"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-bold text-white">
                          {adminInitials}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-white truncate">
                          {adminData?.name || "Administrator"}
                        </p>
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      </div>
                      <p className="text-[11px] text-slate-300 truncate">
                        {adminData?.email || "admin@superapp.com"}
                      </p>
                      <span className="inline-block mt-1 text-[9px] font-bold uppercase tracking-wider bg-white/15 px-1.5 py-0.5 rounded text-indigo-200">
                        System Owner
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dropdown Menu Items */}
                <DropdownMenuGroup className="space-y-0.5">
                  <DropdownMenuItem
                    className="cursor-pointer py-2 px-3 rounded-xl hover:bg-slate-100 focus:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between"
                    onClick={() => navigate("/admin/food/profile")}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
                        <User className="w-3.5 h-3.5" />
                      </div>
                      <span>Admin Profile</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    className="cursor-pointer py-2 px-3 rounded-xl hover:bg-slate-100 focus:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between"
                    onClick={() => navigate("/admin/food/settings")}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
                        <Settings className="w-3.5 h-3.5" />
                      </div>
                      <span>Platform Settings</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    className="cursor-pointer py-2 px-3 rounded-xl hover:bg-slate-100 focus:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between"
                    onClick={() => window.open("/food/user", "_blank")}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
                        <Globe className="w-3.5 h-3.5" />
                      </div>
                      <span>Customer Store App</span>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </DropdownMenuItem>
                </DropdownMenuGroup>

                <DropdownMenuSeparator className="my-1.5 bg-slate-100" />

                {/* Logout Button */}
                <DropdownMenuItem
                  className="cursor-pointer py-2 px-3 rounded-xl text-rose-600 hover:bg-rose-50 hover:text-rose-700 focus:bg-rose-50 focus:text-rose-700 text-xs font-semibold flex items-center gap-2.5 transition-colors"
                  onSelect={() => setTimeout(() => setLogoutOpen(true), 0)}
                >
                  <div className="p-1.5 rounded-lg bg-rose-100/60 text-rose-600">
                    <LogOut className="w-3.5 h-3.5" />
                  </div>
                  <span>Sign Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <ConfirmModal
        open={logoutOpen}
        icon="logout"
        title="Sign out of admin panel?"
        message={`${adminData?.name || "You"}${adminData?.email ? ` (${adminData.email})` : ""} will be signed out on this device. You will need your email and password to get back in.`}
        confirmText="Sign out"
        loadingText="Signing out..."
        loading={loggingOut}
        onConfirm={handleLogout}
        onCancel={() => setLogoutOpen(false)}
      />

      {/* Spotlight Universal Search Modal */}
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="max-w-2xl p-0 bg-white border border-slate-200/90 rounded-2xl shadow-2xl overflow-hidden focus:outline-none"
        >
          {/* Spotlight Search Header */}
          <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/50">
            <div className="relative flex items-center">
              <Search className="absolute left-3.5 w-5 h-5 text-indigo-600 shrink-0" />
              <Input
                ref={searchInputRef}
                type="text"
                placeholder="Search orders, customers, restaurants, food items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-11 pr-16 py-3 text-sm sm:text-base border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 rounded-xl focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 shadow-2xs"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="absolute right-3.5 text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                  ESC
                </kbd>
              )}
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 mt-3 overflow-x-auto pb-1 text-xs">
              {[
                { id: "all", label: "All Items" },
                { id: "orders", label: "Orders" },
                { id: "restaurants", label: "Restaurants" },
                { id: "products", label: "Products" },
                { id: "users", label: "Customers" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSearchCategory(tab.id)}
                  className={`px-3 py-1 rounded-lg font-medium transition-all shrink-0 cursor-pointer ${
                    searchCategory === tab.id
                      ? "bg-indigo-600 text-white shadow-2xs"
                      : "bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-100/70"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Modal Content */}
          <div className="p-4 sm:p-5 max-h-[420px] overflow-y-auto">
            {searchQuery.trim() === "" ? (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 px-1">
                    Quick Navigation
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      {
                        icon: Package,
                        label: "All Orders",
                        path: "/admin/food/orders/all",
                        color: "bg-indigo-50 text-indigo-600 border-indigo-100",
                      },
                      {
                        icon: Building2,
                        label: "Restaurants",
                        path: "/admin/food/restaurants",
                        color: "bg-amber-50 text-amber-600 border-amber-100",
                      },
                      {
                        icon: UtensilsCrossed,
                        label: "Foods Menu",
                        path: "/admin/food/foods",
                        color: "bg-orange-50 text-orange-600 border-orange-100",
                      },
                      {
                        icon: Users,
                        label: "Customers",
                        path: "/admin/food/customers",
                        color: "bg-emerald-50 text-emerald-600 border-emerald-100",
                      },
                      {
                        icon: FileText,
                        label: "Reports",
                        path: "/admin/food/transaction-report",
                        color: "bg-purple-50 text-purple-600 border-purple-100",
                      },
                      {
                        icon: SlidersHorizontal,
                        label: "Master Settings",
                        path: "/admin/master/platform-settings",
                        color: "bg-sky-50 text-sky-600 border-sky-100",
                      },
                      {
                        icon: ShieldCheck,
                        label: "Safety & SOS",
                        path: "/admin/master/safety",
                        color: "bg-rose-50 text-rose-600 border-rose-100",
                      },
                      {
                        icon: Bell,
                        label: "Notifications",
                        path: "/admin/food/notifications",
                        color: "bg-teal-50 text-teal-600 border-teal-100",
                      },
                    ].map((action, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(action.path);
                        }}
                        className="flex flex-col items-start p-3 rounded-xl border border-slate-200/80 bg-white hover:border-indigo-300 hover:shadow-xs transition-all text-left group"
                      >
                        <div
                          className={`p-2 rounded-lg border mb-2 group-hover:scale-105 transition-transform ${action.color}`}
                        >
                          <action.icon className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-semibold text-slate-800 group-hover:text-indigo-600">
                          {action.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Recent Searches */}
                {recentSearches.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-2 px-1">
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Recent Searches</span>
                      </div>
                      <button
                        onClick={clearRecent}
                        className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {recentSearches.map((term, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleRecentClick(term)}
                          className="px-3 py-1 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                        >
                          <span>{term}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {isSearching ? (
                  <div className="text-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto mb-3"></div>
                    <p className="text-sm text-slate-500">Searching platform records...</p>
                  </div>
                ) : Object.keys(filteredAndGroupedResults).length === 0 ? (
                  <div className="text-center py-12">
                    <AlertCircle className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-700">
                      No results found for "{searchQuery}"
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Try searching with a customer name, order ID, restaurant name, or menu dish.
                    </p>
                  </div>
                ) : (
                  Object.entries(filteredAndGroupedResults).map(([type, results]) => (
                    <div key={type} className="mb-4">
                      <div className="flex items-center gap-2 mb-2 px-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {type}s ({results.length})
                        </span>
                        <div className="h-px flex-1 bg-slate-100"></div>
                      </div>
                      <div className="space-y-1.5">
                        {results.map((result, idx) => (
                          <button
                            key={`${type}-${idx}`}
                            onClick={() => handleResultClick(result)}
                            className="w-full flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/40 transition-all text-left group"
                          >
                            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 group-hover:bg-white group-hover:text-indigo-600 group-hover:shadow-2xs transition-colors shrink-0">
                              {result.type === "Order" && <Package className="w-4 h-4" />}
                              {result.type === "User" && <Users className="w-4 h-4" />}
                              {result.type === "Restaurant" && <Building2 className="w-4 h-4" />}
                              {result.type === "Product" && <Utensils className="w-4 h-4" />}
                              {result.type === "Category" && <Grid className="w-4 h-4" />}
                              {result.type === "Addon" && <PlusCircle className="w-4 h-4" />}
                              {!["Order", "User", "Restaurant", "Product", "Category", "Addon"].includes(
                                result.type
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-indigo-700 truncate">
                                {result.title}
                              </p>
                              {result.description && (
                                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {result.description}
                                </p>
                              )}
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Modal Footer Keyboard Hints */}
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
            <div className="flex items-center gap-4">
              <span>
                <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px] font-mono mr-1">
                  ↑↓
                </kbd>
                Navigate
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px] font-mono mr-1">
                  ↵
                </kbd>
                Select
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px] font-mono mr-1">
                  ESC
                </kbd>
                Close
              </span>
            </div>
            <span className="font-medium text-slate-400">Universal Admin Search</span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
