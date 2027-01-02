"use client";

import { useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type Column,
  type ColumnDef,
  type Row,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, ChevronLeftIcon, ChevronRightIcon, Columns3Icon, SearchIcon, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FilterBar, NoMatches, useListFilters, type ListFilters } from "./list-filters";
import { EmptyState } from "./page";

/**
 * DataTable: a list you can search, sort and page through, with a column
 * picker. On phones each row becomes a card (pass `card` to choose what it
 * shows), so nothing needs sideways scrolling. Pass `filters` for the shared
 * filter bar (search, status, dates, people), kept in the web address.
 *
 *   <DataTable data={leads} columns={leadColumns} searchPlaceholder="Search leads" card={(lead) => <LeadCard lead={lead} />} />
 */

export type { ColumnDef } from "@tanstack/react-table";

type DataTableProps<T> = {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  /** Words to search in each row. Leave out to search every text column. */
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  /** How a row looks on a phone. Leave out to keep the table (it scrolls sideways). */
  card?: (row: T) => React.ReactNode;
  pageSize?: number;
  /** Shown when there are no rows at all. */
  empty?: { icon?: LucideIcon; title: string; description?: React.ReactNode; action?: React.ReactNode };
  /** Extra controls next to the search box (an Add button). */
  toolbar?: React.ReactNode;
  /** The shared filter bar, in place of the plain search box. */
  filters?: ListFilters<T>;
  initialSorting?: SortingState;
  getRowId?: (row: T) => string;
  onRowClick?: (row: T) => void;
  className?: string;
};

export function DataTable<T>({
  data,
  columns,
  searchText,
  searchPlaceholder = "Search",
  card,
  pageSize = 20,
  empty,
  toolbar,
  filters,
  initialSorting = [],
  getRowId,
  onRowClick,
  className,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [visibility, setVisibility] = useState<VisibilityState>({});
  const [query, setQuery] = useState("");
  const filtered = useListFilters(filters, data);

  const table = useReactTable({
    data: filters ? filtered.shown : data,
    columns,
    state: { sorting, columnVisibility: visibility, globalFilter: filters ? "" : query },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setVisibility,
    onGlobalFilterChange: setQuery,
    globalFilterFn: searchText ? (row: Row<T>, _id, value: string) => searchText(row.original).toLowerCase().includes(value.toLowerCase()) : "includesString",
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId,
    initialState: { pagination: { pageSize } },
  });

  if (data.length === 0 && empty) return <EmptyState {...empty} className={className} />;

  const rows = table.getRowModel().rows;
  const shown = table.getFilteredRowModel().rows.length;
  const hideable = table.getAllColumns().filter((c) => c.getCanHide() && c.columnDef.header);
  const { pageIndex } = table.getState().pagination;

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {filters ? (
          <FilterBar spec={filters} state={filtered}>
            {toolbar}
          </FilterBar>
        ) : (
          <>
            <InputGroup className="w-full sm:max-w-xs">
              <InputGroupAddon>
                <SearchIcon aria-hidden />
              </InputGroupAddon>
              <InputGroupInput type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
            </InputGroup>
            {toolbar}
          </>
        )}
        {hideable.length > 1 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="ml-auto hidden md:inline-flex">
                <Columns3Icon data-icon="inline-start" />
                Columns
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Show columns</DropdownMenuLabel>
                {hideable.map((column) => (
                  <DropdownMenuCheckboxItem key={column.id} checked={column.getIsVisible()} onCheckedChange={(v) => column.toggleVisibility(Boolean(v))} onSelect={(e) => e.preventDefault()}>
                    {typeof column.columnDef.header === "string" ? column.columnDef.header : column.id}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {card && (
        <ul className="flex flex-col gap-3 md:hidden">
          {rows.map((row) => (
            <li key={row.id}>{card(row.original)}</li>
          ))}
        </ul>
      )}

      <div className={cn("overflow-hidden rounded-lg border bg-card", card && "hidden md:block")}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead key={header.id} aria-sort={sortState(header.column)}>
                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} className={cn(onRowClick && "cursor-pointer")} onClick={onRowClick ? () => onRowClick(row.original) : undefined}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                ))}
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  {filters ? <NoMatches onClear={filtered.clear} /> : <>Nothing matches &ldquo;{query}&rdquo;.</>}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {card && rows.length === 0 && (filters ? <NoMatches onClear={filtered.clear} className="text-center md:hidden" /> : <p className="text-center text-muted-foreground md:hidden">Nothing matches &ldquo;{query}&rdquo;.</p>)}

      {table.getPageCount() > 1 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
          <span aria-live="polite">
            {pageIndex * table.getState().pagination.pageSize + 1}–{Math.min((pageIndex + 1) * table.getState().pagination.pageSize, shown)} of {shown}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
              <ChevronLeftIcon data-icon="inline-start" />
              Previous
            </Button>
            <Button variant="outline" size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
              Next
              <ChevronRightIcon data-icon="inline-end" />
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}

const sortState = <T,>(column: Column<T>) => {
  const dir = column.getIsSorted();
  return dir === "asc" ? "ascending" : dir === "desc" ? "descending" : column.getCanSort() ? "none" : undefined;
};

/** A column header that sorts when clicked. Use as `header: ({ column }) => <SortHeader column={column} label="Value" />`. */
export function SortHeader<T>({ column, label }: { column: Column<T>; label: string }) {
  const dir = column.getIsSorted();
  const Icon = dir === "asc" ? ArrowUpIcon : dir === "desc" ? ArrowDownIcon : ArrowUpDownIcon;
  return (
    <Button variant="ghost" size="sm" className="-ml-2" onClick={() => column.toggleSorting(dir === "asc")}>
      {label}
      <Icon data-icon="inline-end" aria-hidden />
    </Button>
  );
}
