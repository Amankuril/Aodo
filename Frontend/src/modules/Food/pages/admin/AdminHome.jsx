import { useEffect, useState } from "react"
import { verticalAdminPath } from "../../components/admin/AdminSidebar"
import { useNavigate } from "react-router-dom"
import { Card, CardContent, CardHeader, CardTitle } from "@food/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@food/components/ui/select"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Activity, ArrowUpRight, Truck, Store, UserCircle, Clock, CheckCircle, XCircle } from "lucide-react"
import { adminAPI } from "@food/api"
const debugLog = () => {}
const debugError = () => {}

const INR_SYMBOL = "\u20B9"

function formatCurrency(amount, options = {}) {
  const numericAmount = Number(amount || 0)
  const formattedAmount = numericAmount.toLocaleString("en-IN", options)
  return `${INR_SYMBOL}${formattedAmount}`
}


export default function AdminHome() {
  const navigate = useNavigate()
  const [selectedZone, setSelectedZone] = useState("all")
  const [selectedPeriod, setSelectedPeriod] = useState("overall")
  const [isLoading, setIsLoading] = useState(true)
  const [dashboardData, setDashboardData] = useState(null)
  const [zones, setZones] = useState([])

  // Fetch zone list for filter
  useEffect(() => {
    const fetchZones = async () => {
      try {
        const response = await adminAPI.getZones({ page: 1, limit: 1000 })
        const list = response?.data?.data?.zones || []
        setZones(Array.isArray(list) ? list : [])
      } catch (error) {
        debugError("Error fetching zones:", error)
        setZones([])
      }
    }

    fetchZones()
  }, [])

  // Fetch dashboard stats from backend when filters change
  useEffect(() => {
    const fetchDashboardStats = async () => {
      try {
        setIsLoading(true)
        const params = {
          period: selectedPeriod,
          ...(selectedZone !== "all" ? { zoneId: selectedZone } : {}),
        }
        const response = await adminAPI.getDashboardStats(params)
        if (response.data?.success && response.data?.data) {
          setDashboardData(response.data.data)
          debugLog("Dashboard stats fetched:", response.data.data)
        } else {
          setDashboardData(null)
          debugError("Invalid dashboard response format:", response.data)
        }
      } catch (error) {
        setDashboardData(null)
        debugError("Error fetching dashboard stats:", error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchDashboardStats()
  }, [selectedZone, selectedPeriod])

  // Get order stats from real data
  const getOrderStats = () => {
    if (!dashboardData?.orders?.byStatus) {
      return [
        { label: "Delivered", value: 0, color: "#16a34a" },
        { label: "Cancelled", value: 0, color: "#dc2626" },
        { label: "Refunded", value: 0, color: "#d97706" },
        { label: "Pending", value: 0, color: "#a1a1aa" },
      ]
    }

    const byStatus = dashboardData.orders.byStatus
    return [
      { label: "Delivered", value: byStatus.delivered || 0, color: "#16a34a" },
      { label: "Cancelled", value: byStatus.cancelled || 0, color: "#dc2626" },
      { label: "Refunded", value: 0, color: "#d97706" }, // Refunded not tracked separately
      { label: "Pending", value: byStatus.pending || 0, color: "#a1a1aa" },
    ]
  }

  // Get monthly data from real data
  const getMonthlyData = () => {
    if (!dashboardData?.monthlyData || dashboardData.monthlyData.length === 0) {
      // Return empty data structure if no data
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      return monthNames.map(month => ({ month, commission: 0, revenue: 0, orders: 0 }))
    }

    // Use real monthly data from backend
    return dashboardData.monthlyData.map(item => ({
      month: item.month,
      commission: item.commission || 0,
      revenue: item.revenue || 0,
      orders: item.orders || 0
    }))
  }

  const orderStats = getOrderStats()
  const monthlyData = getMonthlyData()

  // Calculate totals from real data
  const revenueTotal = dashboardData?.revenue?.total || 0
  const commissionTotal = dashboardData?.commission?.total || 0
  const ordersTotal = dashboardData?.orders?.total || 0
  const platformFeeTotal = dashboardData?.platformFee?.total || 0
  const deliveryFeeTotal = dashboardData?.deliveryFee?.total || 0
  const gstTotal = dashboardData?.gst?.total || 0
  const totalAdminEarnings = dashboardData?.totalAdminEarnings || 0

  // Additional stats
  const totalRestaurants = dashboardData?.restaurants?.total || 0
  const pendingRestaurantRequests = dashboardData?.restaurants?.pendingRequests || 0
  const totalDeliveryBoys = dashboardData?.deliveryBoys?.total || 0
  const pendingDeliveryBoyRequests = dashboardData?.deliveryBoys?.pendingRequests || 0
  const totalFoods = dashboardData?.foods?.total || 0
  const totalAddons = dashboardData?.addons?.total || 0
  const totalCustomers = dashboardData?.customers?.total || 0
  const pendingOrders = dashboardData?.orderStats?.pending || 0
  const completedOrders = dashboardData?.orderStats?.completed || 0
  const activeOrdersTotal = pendingOrders

  const orderMixTotal = orderStats.reduce((sum, item) => sum + item.value, 0)
  const lastSixMonths = monthlyData.slice(-6)

  const deliveryProfit = dashboardData?.deliveryProfit || 0
  const periodText = {
    overall: "Overall",
    today: "Today",
    week: "This week",
    month: "This month",
    year: "This year",
  }[selectedPeriod] || "Overall"

  const activityFeed = dashboardData?.liveSignals || []

  return (
    <div className="px-4 pb-10 pt-4 lg:px-6">
      <div className="relative">
        {isLoading && (
          <div className="absolute inset-0 z-20 flex items-start justify-center bg-white/60 pt-24">
            <div className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm text-neutral-600 ring-1 ring-neutral-200">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-700" />
              Updating
            </div>
          </div>
        )}

        <div className="flex flex-col gap-4 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-neutral-900">Dashboard</h1>
            <p className="mt-1 text-sm text-neutral-500">
              Food orders, money and partners, {periodText.toLowerCase()}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select value={selectedZone} onValueChange={setSelectedZone}>
              <SelectTrigger className="h-9 min-w-[160px] border-neutral-200 bg-white text-neutral-900">
                <SelectValue placeholder="All zones" />
              </SelectTrigger>
              <SelectContent className="border-neutral-200 bg-white text-neutral-900">
                <SelectItem value="all">All zones</SelectItem>
                {zones.map((zone) => (
                  <SelectItem key={zone._id} value={zone._id}>
                    {zone.zoneName || zone.name || "Unnamed zone"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
              <SelectTrigger className="h-9 min-w-[140px] border-neutral-200 bg-white text-neutral-900">
                <SelectValue placeholder="Overall" />
              </SelectTrigger>
              <SelectContent className="border-neutral-200 bg-white text-neutral-900">
                <SelectItem value="overall">Overall</SelectItem>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="week">This week</SelectItem>
                <SelectItem value="month">This month</SelectItem>
                <SelectItem value="year">This year</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-6">
          {/* Money: the four figures that matter most */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Platform total"
              value={formatCurrency(totalAdminEarnings, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              helper="Commission, platform fee, delivery net and GST"
              path="/admin/food/transaction-report"
              lead
            />
            <MetricCard
              title="Gross revenue"
              value={formatCurrency(revenueTotal)}
              helper={`All order value, ${periodText.toLowerCase()}`}
              path="/admin/food/transaction-report"
            />
            <MetricCard
              title="Commission earned"
              value={formatCurrency(commissionTotal)}
              helper="Restaurant cut"
              path={verticalAdminPath("/admin/food/restaurants/commission")}
            />
            <MetricCard
              title="Orders in progress"
              value={activeOrdersTotal.toLocaleString("en-IN")}
              helper="Waiting to be processed"
              path="/admin/food/orders/processing"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="min-w-0 border-neutral-200 bg-white shadow-none lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between gap-4 pb-2">
                <div>
                  <CardTitle className="text-base font-medium text-neutral-900">Revenue by month</CardTitle>
                  <p className="mt-1 text-sm text-neutral-500">Gross revenue and commission</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-neutral-500">
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full bg-[#c2410c]" />Revenue</span>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full bg-neutral-400" />Commission</span>
                </div>
              </CardHeader>
              <CardContent className="min-w-0 pt-2">
                <div className="h-80 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} debounce={200}>
                    <AreaChart data={monthlyData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#c2410c" stopOpacity={0.14} />
                          <stop offset="100%" stopColor="#c2410c" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="#f0f0f0" />
                      <XAxis dataKey="month" tickLine={false} axisLine={false} tick={AXIS_TICK} />
                      <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={56} tickFormatter={compactNumber} />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        labelStyle={{ color: "#171717" }}
                        itemStyle={{ color: "#404040" }}
                        formatter={(v) => formatCurrency(v)}
                      />
                      <Area isAnimationActive={false}
                        type="monotone"
                        dataKey="revenue"
                        stroke="#c2410c"
                        strokeWidth={2}
                        fill="url(#revFill)"
                        name="Gross revenue"
                      />
                      <Area isAnimationActive={false}
                        type="monotone"
                        dataKey="commission"
                        stroke="#a3a3a3"
                        strokeWidth={1.5}
                        fill="transparent"
                        name="Commission"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0 border-neutral-200 bg-white shadow-none">
              <CardHeader className="flex flex-row items-start justify-between gap-4 pb-2">
                <div>
                  <CardTitle className="text-base font-medium text-neutral-900">Order mix</CardTitle>
                  <p className="mt-1 text-sm text-neutral-500">Share by status</p>
                </div>
                <span className="font-mono text-xs text-neutral-500">{orderMixTotal.toLocaleString("en-IN")} orders</span>
              </CardHeader>
              <CardContent className="min-w-0 pt-2">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                  {orderMixTotal > 0 && orderStats.map((item) => (
                    <span key={item.label} style={{ width: `${(item.value / orderMixTotal) * 100}%`, background: item.color }} />
                  ))}
                </div>
                <div className="mt-4 divide-y divide-neutral-100">
                  {orderStats.map((item) => (
                    <button
                      type="button"
                      key={item.label}
                      onClick={() => navigate(ORDER_ROUTES[item.label] || "/admin/food/orders/all")}
                      className="flex w-full items-center justify-between gap-3 rounded-md px-1 py-2.5 text-left transition-colors hover:bg-neutral-50"
                    >
                      <span className="flex items-center gap-2 text-sm text-neutral-800">
                        <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
                        {item.label}
                      </span>
                      <span className="flex items-baseline gap-3">
                        <span className="font-mono text-sm text-neutral-900 tabular-nums">{item.value.toLocaleString("en-IN")}</span>
                        <span className="w-10 text-right font-mono text-xs text-neutral-400 tabular-nums">
                          {orderMixTotal > 0 ? `${Math.round((item.value / orderMixTotal) * 100)}%` : "–"}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Fees and the network: quieter, compact */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="border-neutral-200 bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-medium text-neutral-900">Fees and tax</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-neutral-100 pt-0">
                <StatRow label="Platform fee" value={formatCurrency(platformFeeTotal)} path="/admin/food/fee-settings" />
                <StatRow label="Delivery fee" value={formatCurrency(deliveryFeeTotal)} path="/admin/food/transaction-report" />
                <StatRow label="Delivery net" value={formatCurrency(deliveryProfit)} path="/admin/food/transaction-report" />
                <StatRow label="GST collected" value={formatCurrency(gstTotal)} path="/admin/food/tax-report" />
              </CardContent>
            </Card>

            <Card className="border-neutral-200 bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-medium text-neutral-900">Partners and customers</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-neutral-100 pt-0">
                <StatRow label="Restaurants" value={totalRestaurants.toLocaleString("en-IN")} path={verticalAdminPath("/admin/food/restaurants")} />
                <StatRow label="Restaurant requests" value={pendingRestaurantRequests.toLocaleString("en-IN")} path={verticalAdminPath("/admin/food/restaurants/joining-request")} flag={pendingRestaurantRequests > 0} />
                <StatRow label="Delivery partners" value={totalDeliveryBoys.toLocaleString("en-IN")} path="/admin/food/delivery-partners" />
                <StatRow label="Delivery partner requests" value={pendingDeliveryBoyRequests.toLocaleString("en-IN")} path="/admin/food/delivery-partners/join-request" flag={pendingDeliveryBoyRequests > 0} />
                <StatRow label="Customers" value={totalCustomers.toLocaleString("en-IN")} path="/admin/food/customers" />
              </CardContent>
            </Card>

            <Card className="border-neutral-200 bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-medium text-neutral-900">Menu and orders</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-neutral-100 pt-0">
                <StatRow label="Food items" value={totalFoods.toLocaleString("en-IN")} path="/admin/food/foods" />
                <StatRow label="Add-ons" value={totalAddons.toLocaleString("en-IN")} path="/admin/food/addons" />
                <StatRow label="Pending orders" value={pendingOrders.toLocaleString("en-IN")} path="/admin/food/orders/pending" flag={pendingOrders > 0} />
                <StatRow label="Delivered orders" value={completedOrders.toLocaleString("en-IN")} path="/admin/food/orders/delivered" />
                <StatRow label="All orders" value={ordersTotal.toLocaleString("en-IN")} path="/admin/food/orders/all" />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="min-w-0 border-neutral-200 bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-medium text-neutral-900">Orders, last 6 months</CardTitle>
                <p className="mt-1 text-sm text-neutral-500">Latest month in colour</p>
              </CardHeader>
              <CardContent className="min-w-0 pt-2">
                <div className="h-56 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} debounce={200}>
                    <BarChart data={lastSixMonths} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="#f0f0f0" />
                      <XAxis dataKey="month" tickLine={false} axisLine={false} tick={AXIS_TICK} />
                      <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={40} allowDecimals={false} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "#fafafa" }} labelStyle={{ color: "#171717" }} itemStyle={{ color: "#404040" }} />
                      <Bar isAnimationActive={false} dataKey="orders" radius={[4, 4, 0, 0]} name="Orders" maxBarSize={28}>
                        {lastSixMonths.map((_, i) => (
                          <Cell key={i} fill={i === lastSixMonths.length - 1 ? "#c2410c" : "#d4d4d8"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border-neutral-200 bg-white shadow-none lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-medium text-neutral-900">Recent activity</CardTitle>
                <p className="mt-1 text-sm text-neutral-500">Orders, partners and customers as they happen</p>
              </CardHeader>
              <CardContent className="h-[268px] overflow-y-auto pt-0 custom-scrollbar">
                {activityFeed.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-neutral-400">
                    <Activity className="mb-2 h-5 w-5" strokeWidth={1.5} />
                    <p className="text-sm">Nothing new yet</p>
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {activityFeed.map((item, idx) => {
                      const Icon = ACTIVITY_ICON[item.type] || Activity
                      return (
                        <div key={idx} className="flex items-start gap-3 py-2.5">
                          <span className="relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                            <Icon className="h-4 w-4 text-neutral-400" strokeWidth={1.5} />
                            {ACTIVITY_DOT[item.type] && (
                              <span className={`absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full ${ACTIVITY_DOT[item.type]}`} />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-3">
                              <p className="truncate text-sm text-neutral-900">{item.title}</p>
                              <span className="whitespace-nowrap font-mono text-xs text-neutral-400">{item.time}</span>
                            </div>
                            <p className="line-clamp-1 text-xs text-neutral-500">{item.detail}</p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}

const AXIS_TICK = { fill: "#737373", fontSize: 12, fontFamily: "JetBrains Mono, ui-monospace, monospace" }
const TOOLTIP_STYLE = { background: "#ffffff", border: "1px solid #e4e4e7", borderRadius: 8, boxShadow: "0 4px 12px rgba(0,0,0,0.06)", fontSize: 12 }

const ORDER_ROUTES = {
  Delivered: "/admin/food/orders/delivered",
  Cancelled: "/admin/food/orders/canceled",
  Refunded: "/admin/food/orders/refunded",
  Pending: "/admin/food/orders/pending",
}

const ACTIVITY_ICON = {
  order_pending: Clock,
  order_delivered: CheckCircle,
  order_cancelled: XCircle,
  restaurant: Store,
  delivery: Truck,
  customer: UserCircle,
}

// Only states that need attention get a colour.
const ACTIVITY_DOT = {
  order_pending: "bg-amber-500",
  order_delivered: "bg-emerald-500",
  order_cancelled: "bg-red-500",
}

function compactNumber(n) {
  const v = Number(n || 0)
  if (v >= 10000000) return `${(v / 10000000).toFixed(1).replace(/\.0$/, "")}Cr`
  if (v >= 100000) return `${(v / 100000).toFixed(1).replace(/\.0$/, "")}L`
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(v)
}

function MetricCard({ title, value, helper, path, lead = false }) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => path && navigate(path)}
      className="group flex flex-col items-start rounded-xl border border-neutral-200 bg-white px-5 py-4 text-left transition-colors hover:border-neutral-300"
    >
      <span className="flex w-full items-center justify-between text-sm text-neutral-500">
        {title}
        <ArrowUpRight className="h-4 w-4 text-neutral-300 transition-colors group-hover:text-neutral-500" strokeWidth={1.5} />
      </span>
      <span className={`mt-2 font-mono text-2xl tabular-nums leading-tight ${lead ? "text-[#c2410c]" : "text-neutral-900"}`}>
        {value}
      </span>
      <span className="mt-1 line-clamp-1 text-xs text-neutral-500">{helper}</span>
    </button>
  )
}

function StatRow({ label, value, path, flag = false }) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => path && navigate(path)}
      className="flex w-full items-center justify-between gap-3 rounded-md px-1 py-2.5 text-left transition-colors hover:bg-neutral-50"
    >
      <span className="flex items-center gap-2 text-sm text-neutral-600">
        {label}
        {flag && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-label="Needs attention" />}
      </span>
      <span className="font-mono text-sm text-neutral-900 tabular-nums">{value}</span>
    </button>
  )
}
