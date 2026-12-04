import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, CircleAlert, RefreshCw, ShieldAlert } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { adminService } from '../../services/adminService';
import { BACKEND_LABEL } from '../../../../shared/api/runtimeConfig';

const DASHBOARD_REFRESH_INTERVAL_MS = 20000;

const ACCENT = '#c2410c';
const AXIS_TICK = { fill: '#737373', fontSize: 12, fontFamily: 'JetBrains Mono, ui-monospace, monospace' };

const formatCurrency = (value) => {
  const num = Number(value || 0);
  return '₹' + num.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
};

const compactRupees = (val) => {
  const v = Number(val || 0);
  if (v >= 10000000) return `₹${(v / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (v >= 100000) return `₹${(v / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (v >= 1000) return `₹${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `₹${v}`;
};

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-[0_4px_12px_rgba(0,0,0,0.06)]">
      <p className="font-medium text-slate-900">{label}</p>
      <p className="mt-0.5 font-mono tabular-nums text-slate-600">{formatCurrency(payload[0].value)}</p>
    </div>
  );
};

// A figure: label, number, one line of context. The whole card opens its list.
const StatCard = ({ title, value, helper, flag = false, lead = false, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="group flex flex-col items-start rounded-xl border border-slate-200 bg-white px-5 py-4 text-left transition-colors hover:border-slate-300"
  >
    <span className="flex w-full items-center justify-between text-sm text-slate-500">
      <span className="flex items-center gap-2">
        {title}
        {flag && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-label="Needs attention" />}
      </span>
      <ArrowUpRight size={16} strokeWidth={1.5} className="text-slate-300 transition-colors group-hover:text-slate-500" />
    </span>
    <span className={`mt-2 font-mono text-2xl leading-tight tabular-nums ${lead ? 'text-[#c2410c]' : 'text-slate-900'}`}>{value}</span>
    {helper && <span className="mt-1 line-clamp-1 text-xs text-slate-500">{helper}</span>}
  </button>
);

// One row of a ranked list: label, figure, a thin bar for its share.
const ShareRow = ({ label, value, share, note, color = '#a1a1aa' }) => (
  <div className="py-2.5">
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-slate-700">
        {label}
        {note && <span className="ml-2 text-xs text-slate-400">{note}</span>}
      </span>
      <span className="flex items-baseline gap-3">
        <span className="font-mono tabular-nums text-slate-900">{value}</span>
        <span className="w-10 text-right font-mono text-xs tabular-nums text-slate-400">{share}%</span>
      </span>
    </div>
    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full" style={{ width: `${share}%`, background: color }} />
    </div>
  </div>
);

const Panel = ({ title, subtitle, action, className = '', children }) => (
  <section className={`flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white ${className}`}>
    <div className="flex items-start justify-between gap-4 px-5 pt-4">
      <div>
        <h3 className="text-base font-medium text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
    <div className="flex-1 px-5 pb-4 pt-3">{children}</div>
  </section>
);

const LinkButton = ({ onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex shrink-0 items-center gap-1 text-sm text-slate-600 transition-colors hover:text-slate-900"
  >
    {children} <ArrowUpRight size={14} strokeWidth={1.5} />
  </button>
);

const DashboardSkeleton = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={`skel-card-${i}`} className="h-[104px] animate-pulse rounded-xl border border-slate-200 bg-white" />
      ))}
    </div>
    <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-2" />
      <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  </div>
);

const pct = (part, whole) => (Number(whole) > 0 ? Math.min(100, Math.round((Number(part || 0) / Number(whole)) * 100)) : 0);

export default function MainDashboard() {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [tripPeriod, setTripPeriod] = useState('today'); // 'today' | 'overall'

  const fetchDashboardData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      const response = await adminService.getDashboardData();
      const data = response?.data || response;
      setDashboard(data || {});
      setDashboardError('');
      setLastUpdatedAt(new Date());
    } catch (err) {
      console.error('Dashboard Fetch Error:', err);
      setDashboardError(
        err?.status
          ? err?.message || 'Dashboard metrics could not be loaded.'
          : `Dashboard backend is unreachable at ${BACKEND_LABEL}. Please ensure the server is running.`
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();

    const intervalId = window.setInterval(() => {
      fetchDashboardData({ silent: true });
    }, DASHBOARD_REFRESH_INTERVAL_MS);

    const handleWindowFocus = () => {
      fetchDashboardData({ silent: true });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchDashboardData({ silent: true });
      }
    };

    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchDashboardData]);

  // Data Selectors
  const todayTrips = dashboard?.todayTrips || {};
  const overallTrips = dashboard?.overallTrips || {};
  const todayEarnings = dashboard?.todayEarnings || {};
  const overallEarnings = dashboard?.overallEarnings || {};
  const cancelChart = dashboard?.cancelChart || {};
  const notifiedSos = dashboard?.notifiedSos || {};
  const totalDrivers = dashboard?.totalDrivers || {};
  const totalUsers = dashboard?.totalUsers || 0;
  const passengers = dashboard?.passengers || {};
  const live = dashboard?.live || {};
  const trend = dashboard?.trend || [];
  const utilisation = Number(dashboard?.utilisation ?? totalDrivers?.utilisation ?? 0);
  const showMoney = dashboard?.financeVisible !== false;

  // Active trip period (today / overall) for the ride mix
  const activeTripStats = tripPeriod === 'today' ? todayTrips : overallTrips;

  const activeTripTotal =
    Number(activeTripStats.completed || 0) +
    Number(activeTripStats.cancelled || 0) +
    Number(activeTripStats.scheduled || 0);

  // Revenue & Trajectory Data for Area Chart
  const revenueChartData = useMemo(() => {
    if (Array.isArray(trend) && trend.length > 0) {
      return trend.map((t) => ({
        label: t.label || t.key,
        revenue: Number(t.grossFare || 0),
        completed: Number(t.completed || 0),
        requested: Number(t.requested || 0),
      }));
    }
    if (Array.isArray(overallEarnings.chart) && overallEarnings.chart.length > 0) {
      return overallEarnings.chart.map((p) => ({
        label: p.label,
        revenue: Number(p.amount || 0),
        completed: 0,
        requested: 0,
      }));
    }
    return [
      { label: 'Mon', revenue: 0, completed: 0, requested: 0 },
      { label: 'Tue', revenue: 0, completed: 0, requested: 0 },
      { label: 'Wed', revenue: 0, completed: 0, requested: 0 },
      { label: 'Thu', revenue: 0, completed: 0, requested: 0 },
      { label: 'Fri', revenue: 0, completed: 0, requested: 0 },
      { label: 'Sat', revenue: 0, completed: 0, requested: 0 },
      { label: 'Sun', revenue: 0, completed: 0, requested: 0 },
    ];
  }, [trend, overallEarnings.chart]);


  const cancelRows = [
    { label: 'Passenger cancelled', count: Number(cancelChart.byUser || 0) },
    { label: 'Driver cancelled', count: Number(cancelChart.byDriver || 0) },
    { label: 'No driver found', count: Number(cancelChart.noDriver || 0) },
    { label: 'Admin or system', count: Number(cancelChart.byAdmin || 0) + Number(cancelChart.bySystem || 0) },
  ];
  const cancelTotal = Number(cancelChart.total || 0) || cancelRows.reduce((n, r) => n + r.count, 0);

  const rideRows = [
    { label: 'Completed', count: Number(activeTripStats.completed || 0), color: '#16a34a' },
    { label: 'Cancelled', count: Number(activeTripStats.cancelled || 0), color: '#dc2626' },
    { label: 'Scheduled', count: Number(activeTripStats.scheduled || 0), color: '#a1a1aa' },
  ];

  const sosOpen = Number(notifiedSos.total || 0);
  const grossTotal = Number(overallEarnings.total || 0);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-3 pb-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Rides, drivers and fares, refreshed every 20 seconds</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-xs text-slate-500">
            {/* The one live thing on the page: the numbers refresh on their own. */}
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Live
            {lastUpdatedAt && (
              <span className="hidden font-mono tabular-nums md:inline">
                · {lastUpdatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={() => fetchDashboardData({ silent: false })}
            disabled={isLoading || isRefreshing}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={14} strokeWidth={1.5} className={isRefreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {dashboardError && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <CircleAlert size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-amber-600" />
          <div className="flex-1 text-sm">
            <p className="font-medium text-amber-900">Live numbers could not load</p>
            <p className="mt-0.5 text-amber-800">{dashboardError}</p>
          </div>
          <button type="button" onClick={() => fetchDashboardData()} className="shrink-0 text-sm font-medium text-amber-900 underline">
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <DashboardSkeleton />
      ) : (
        <>
          {/* Lead figures */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Fares today"
              value={showMoney ? formatCurrency(todayEarnings.total) : 'Hidden'}
              helper={
                showMoney
                  ? `${todayTrips.completed || 0} rides completed · ${formatCurrency(todayEarnings.admin_commission)} commission`
                  : `${todayTrips.completed || 0} rides completed`
              }
              lead
              onClick={() => navigate('/taxi/admin/earnings')}
            />
            <StatCard
              title="Drivers"
              value={Number(totalDrivers.total || 0).toLocaleString('en-IN')}
              helper={`${totalDrivers.approved || 0} approved · ${totalDrivers.online || 0} online now`}
              onClick={() => navigate('/taxi/admin/drivers')}
            />
            <StatCard
              title="Drivers waiting for approval"
              value={Number(totalDrivers.pending || 0).toLocaleString('en-IN')}
              helper={totalDrivers.pending > 0 ? 'Documents to check' : 'Nothing waiting'}
              flag={totalDrivers.pending > 0}
              onClick={() => navigate('/taxi/admin/drivers/pending')}
            />
            <StatCard
              title="Passengers"
              value={Number(totalUsers || 0).toLocaleString('en-IN')}
              helper={`${passengers.active || totalUsers || 0} active · ${passengers.new || 0} new this week`}
              onClick={() => navigate('/taxi/admin/users')}
            />
          </div>

          {/* Right now */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between px-5 pt-4">
              <h3 className="text-base font-medium text-slate-900">Right now</h3>
              <LinkButton onClick={() => navigate('/taxi/admin/ongoing')}>Ongoing trips</LinkButton>
            </div>
            <div className="grid grid-cols-2 divide-slate-100 px-5 pb-4 pt-3 sm:grid-cols-4 sm:divide-x">
              {[
                { label: 'Looking for a driver', value: live.searching || 0, flag: (live.searching || 0) > 0 },
                { label: 'Trips on the road', value: live.ongoing || 0 },
                { label: 'Drivers free', value: totalDrivers.available || 0 },
              ].map((item, i) => (
                <div key={item.label} className={`py-2 ${i > 0 ? 'sm:pl-5' : ''}`}>
                  <p className="flex items-center gap-2 text-sm text-slate-500">
                    {item.label}
                    {item.flag && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                  </p>
                  <p className="mt-1 font-mono text-xl tabular-nums text-slate-900">{item.value}</p>
                </div>
              ))}
              <div className="py-2 sm:pl-5">
                <p className="text-sm text-slate-500">Fleet busy</p>
                <p className="mt-1 font-mono text-xl tabular-nums text-slate-900">{utilisation}%</p>
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-[#c2410c]" style={{ width: `${Math.min(100, Math.max(0, utilisation))}%` }} />
                </div>
              </div>
            </div>
          </section>

          {/* Main chart + ride mix */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel
              className="lg:col-span-2"
              title="Fares over time"
              subtitle="Gross fare of completed rides"
              action={<LinkButton onClick={() => navigate('/taxi/admin/earnings')}>Earnings</LinkButton>}
            >
              <div className="h-72 w-full min-h-[280px]">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0} debounce={200}>
                  <AreaChart data={revenueChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="taxiFareFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={ACCENT} stopOpacity={0.14} />
                        <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#f0f0f0" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} />
                    <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={56} tickFormatter={compactRupees} />
                    <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#e4e4e7' }} />
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke={ACCENT}
                      strokeWidth={2}
                      fill="url(#taxiFareFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel
              title="Ride mix"
              subtitle={`${activeTripTotal.toLocaleString('en-IN')} rides`}
              action={
                <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">
                  {[
                    ['today', 'Today'],
                    ['overall', 'Overall'],
                  ].map(([key, text]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTripPeriod(key)}
                      className={`rounded-md px-2.5 py-1 transition-colors ${
                        tripPeriod === key ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(0,0,0,0.08)]' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {text}
                    </button>
                  ))}
                </div>
              }
            >
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                {activeTripTotal > 0 &&
                  rideRows.map((r) => <span key={r.label} style={{ width: `${pct(r.count, activeTripTotal)}%`, background: r.color }} />)}
              </div>
              <div className="mt-3 divide-y divide-slate-100">
                {rideRows.map((r) => (
                  <div key={r.label} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="flex items-center gap-2 text-slate-700">
                      <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
                      {r.label}
                    </span>
                    <span className="flex items-baseline gap-3">
                      <span className="font-mono tabular-nums text-slate-900">{r.count.toLocaleString('en-IN')}</span>
                      <span className="w-10 text-right font-mono text-xs tabular-nums text-slate-400">
                        {activeTripTotal > 0 ? `${pct(r.count, activeTripTotal)}%` : '–'}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          {/* Money */}
          {showMoney && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Panel
                title="All-time money"
                subtitle={`${overallEarnings.trips || 0} trips`}
                action={<LinkButton onClick={() => navigate('/taxi/admin/earnings')}>Finance report</LinkButton>}
              >
                <div className="divide-y divide-slate-100">
                  {[
                    { label: 'Gross fares', value: formatCurrency(overallEarnings.total) },
                    { label: 'Platform commission', value: formatCurrency(overallEarnings.admin_commission), lead: true },
                    { label: 'Paid to drivers', value: formatCurrency(overallEarnings.driver_earnings) },
                    { label: 'Net platform margin', value: formatCurrency(overallEarnings.net_earnings || overallEarnings.admin_commission) },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="text-slate-600">{row.label}</span>
                      <span className={`font-mono tabular-nums ${row.lead ? 'text-[#c2410c]' : 'text-slate-900'}`}>{row.value}</span>
                    </div>
                  ))}
                </div>
              </Panel>

              <Panel title="How passengers paid" subtitle="Share of gross fares">
                <div className="divide-y divide-slate-100">
                  <ShareRow label="Cash" note="to the driver" value={formatCurrency(overallEarnings.by_cash)} share={pct(overallEarnings.by_cash, grossTotal)} />
                  <ShareRow label="Wallet" note="in the app" value={formatCurrency(overallEarnings.by_wallet)} share={pct(overallEarnings.by_wallet, grossTotal)} />
                  <ShareRow label="Card, UPI, online" note="payment gateway" value={formatCurrency(overallEarnings.by_card)} share={pct(overallEarnings.by_card, grossTotal)} />
                </div>
              </Panel>
            </div>
          )}

          {/* Cancellations + safety */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel
              className="lg:col-span-2"
              title="Why rides were cancelled"
              subtitle={`${cancelTotal.toLocaleString('en-IN')} cancelled${
                dashboard?.cancellationRate !== undefined ? ` · ${dashboard.cancellationRate}% of rides` : ''
              }`}
              action={<LinkButton onClick={() => navigate('/taxi/admin/trips')}>Trips</LinkButton>}
            >
              <div className="divide-y divide-slate-100">
                {[...cancelRows]
                  .sort((a, b) => b.count - a.count)
                  .map((r, i) => (
                    <ShareRow
                      key={r.label}
                      label={r.label}
                      value={r.count.toLocaleString('en-IN')}
                      share={pct(r.count, cancelTotal)}
                      color={i === 0 && r.count > 0 ? ACCENT : '#a1a1aa'}
                    />
                  ))}
              </div>
            </Panel>

            <Panel title="SOS and safety" subtitle="Emergency alerts from rides">
              <div className="flex h-full flex-col">
                <div className="flex items-center gap-3">
                  <ShieldAlert size={20} strokeWidth={1.5} className={sosOpen > 0 ? 'text-red-600' : 'text-slate-400'} />
                  <span className={`font-mono text-3xl tabular-nums ${sosOpen > 0 ? 'text-red-600' : 'text-slate-900'}`}>{sosOpen}</span>
                  <span className="text-sm text-slate-500">{sosOpen > 0 ? 'open alerts' : 'no open alerts'}</span>
                </div>
                <div className="mt-3 divide-y divide-slate-100 text-sm">
                  <div className="flex justify-between py-2">
                    <span className="text-slate-600">Assigned</span>
                    <span className="font-mono tabular-nums text-slate-900">{notifiedSos.assigned || 0}</span>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-slate-600">Resolved</span>
                    <span className="font-mono tabular-nums text-slate-900">{notifiedSos.closed || 0}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/taxi/admin/safety/sos')}
                  className={`mt-auto h-9 w-full rounded-lg text-sm font-medium transition-colors ${
                    sosOpen > 0 ? 'bg-red-600 text-white hover:bg-red-700' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Open SOS center
                </button>
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
