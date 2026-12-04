import { Search, SlidersHorizontal, Download, ChevronDown, Columns3, FileSpreadsheet, FileText } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@food/components/ui/dropdown-menu"

const QUIET_BUTTON =
  "inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"

export default function OrdersTopbar({
  title,
  count,
  searchQuery,
  setSearchQuery,
  onFilterClick,
  activeFiltersCount,
  onExport,
  onSettingsClick,
}) {
  const filtered = activeFiltersCount > 0
  return (
    <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <h1 className="flex items-baseline gap-3 text-2xl font-semibold text-slate-900">
        {title}
        <span className="font-mono text-sm font-normal text-slate-500 tabular-nums">{count}</span>
      </h1>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex-1 sm:flex-initial">
          <span className="sr-only">Search orders</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.5} />
          <input
            type="text"
            placeholder="Search orders"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-400 focus:outline-none sm:w-72"
          />
        </label>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className={QUIET_BUTTON}>
              <Download className="h-4 w-4 text-slate-500" strokeWidth={1.5} />
              Export
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.5} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="z-50 w-48 rounded-lg border border-slate-200 bg-white shadow-md">
            <DropdownMenuLabel className="text-xs font-normal text-slate-500">Export as</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onExport("excel")} className="cursor-pointer gap-2">
              <FileSpreadsheet className="h-4 w-4 text-slate-500" strokeWidth={1.5} />
              Excel
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExport("pdf")} className="cursor-pointer gap-2">
              <FileText className="h-4 w-4 text-slate-500" strokeWidth={1.5} />
              PDF
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="button"
          onClick={onFilterClick}
          className={`${QUIET_BUTTON} ${filtered ? "border-indigo-300 bg-indigo-50 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50" : ""}`}
        >
          <SlidersHorizontal className={`h-4 w-4 ${filtered ? "text-indigo-600" : "text-slate-500"}`} strokeWidth={1.5} />
          Filters
          {filtered && <span className="font-mono text-xs tabular-nums">{activeFiltersCount}</span>}
        </button>
        <button
          type="button"
          onClick={onSettingsClick}
          aria-label="Choose columns"
          title="Choose columns"
          className={`${QUIET_BUTTON} w-9 justify-center px-0`}
        >
          <Columns3 className="h-4 w-4 text-slate-500" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  )
}
