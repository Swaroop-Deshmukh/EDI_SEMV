'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  Loader2,
  Building2,
  Landmark,
  Share2,
  MapPin,
  X,
  ExternalLink,
} from 'lucide-react';
import { useBuyers, useVendor, useVendors } from '@/api/hooks';
import { apiClient } from '@/api/client';
import { NetworkGraphParams, NetworkMode, VendorSortBy } from '@/api/types';
import { NetworkGraph } from '@/components/common/NetworkGraph';
import { formatInrCrore, formatMoney } from '@/utils/format';

type TabKey = 'vendors' | 'departments' | 'network';

function VendorDepartmentContent() {
  const params = useSearchParams();
  const initialTab = (params.get('tab') as TabKey) || 'vendors';
  const initialSearch = params.get('search') || '';
  const [tab, setTab] = useState<TabKey>(['vendors', 'departments', 'network'].includes(initialTab) ? initialTab : 'vendors');

  // Vendor state
  const [vendorInput, setVendorInput] = useState(initialSearch);
  const [vendorSearch, setVendorSearch] = useState(initialSearch);
  const [sortBy, setSortBy] = useState<VendorSortBy>('total_value');
  const [vendorPage, setVendorPage] = useState(1);
  const [selectedVendorId, setSelectedVendorId] = useState<string>('');

  useEffect(() => {
    const id = setTimeout(() => {
      setVendorSearch(vendorInput.trim());
      setVendorPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [vendorInput]);

  const { data: vendorsData, isLoading: vendorsLoading, isError: vendorsError } = useVendors({
    page: vendorPage,
    page_size: 20,
    search: vendorSearch || undefined,
    sort_by: sortBy,
    sort_order: sortBy === 'vendor_name' ? 'asc' : 'desc',
  });
  const { data: vendorDetail, isLoading: vendorDetailLoading } = useVendor(selectedVendorId);

  // Department / Buyer state
  const [buyerSearch, setBuyerSearch] = useState(initialSearch);
  const { data: buyersData, isLoading: buyersLoading } = useBuyers({
    page_size: 100,
    search: buyerSearch.trim() || undefined,
  });

  // Network graph state
  const [netMode, setNetMode] = useState<NetworkMode>('auto');
  const [assamOnly, setAssamOnly] = useState(false);
  const [minProjects, setMinProjects] = useState(3);
  const netParams: NetworkGraphParams =
    netMode === 'co_bid' ? { mode: netMode } : { mode: netMode, assam_only: assamOnly, min_projects: minProjects };
  const { data: netData } = useQuery({
    queryKey: ['network', netParams],
    queryFn: () => apiClient.getNetworkGraph(netParams),
    staleTime: 5 * 60_000,
    enabled: tab === 'network',
  });

  const vendors = vendorsData?.items ?? [];
  const buyers = buyersData?.items ?? [];

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="rounded-lg border border-slate-200 border-t-4 border-t-[#0F3264] bg-white p-5 shadow-xs space-y-4">
        <div>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
            Entity Surveillance
          </span>
          <h1 className="text-lg font-bold text-slate-900 mt-1">Vendor &amp; Department Analysis</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            <strong>Assam OCDS Feed:</strong> 34,232 tender notices across 101 state procuring departments.{' '}
            <strong>World Bank IPF India Awards:</strong> 9,529 normalized suppliers across 24,067 contract awards (51 links matched to 43 Assam tenders; USD converted at historical RBI rates).
          </p>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3" role="tablist">
          {[
            { key: 'vendors' as const, label: 'Vendor Registry', icon: Building2 },
            { key: 'departments' as const, label: 'Department Statistics', icon: Landmark },
            { key: 'network' as const, label: 'Relationship Graph', icon: Share2 },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === key
                  ? 'bg-[#0F3264] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: VENDOR REGISTRY */}
      {tab === 'vendors' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={vendorInput}
                onChange={(e) => setVendorInput(e.target.value)}
                placeholder="Search normalized vendor names..."
                className="field pl-9"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as VendorSortBy);
                  setVendorPage(1);
                }}
                className="field w-48"
              >
                <option value="total_value">Total Awarded Value</option>
                <option value="total_awards">Number of Awards</option>
                <option value="last_award_date">Most Recent Award</option>
                <option value="vendor_name">Name (A–Z)</option>
              </select>
            </div>
            {vendorsData && (
              <span className="text-xs font-mono text-slate-500">
                {vendorsData.total.toLocaleString('en-IN')} vendors
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className={`rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden ${selectedVendorId ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
              {vendorsLoading ? (
                <div className="p-12 flex flex-col items-center text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0F3264] mb-2" />
                  <span className="text-xs">Loading vendors...</span>
                </div>
              ) : vendorsError ? (
                <div className="p-10 text-center text-xs text-red-700">Failed to load vendor registry.</div>
              ) : vendors.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">No vendors found.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left gov-table">
                    <thead>
                      <tr>
                        <th>Normalized Vendor Name</th>
                        <th>Country</th>
                        <th className="text-right">Awards</th>
                        <th className="text-right">Awarded Value (INR)</th>
                        <th className="text-right">Linked Tenders</th>
                        <th>Last Award</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {vendors.map((v) => (
                        <tr
                          key={v.vendor_id}
                          className={`hover:bg-slate-50 ${selectedVendorId === v.vendor_id ? 'bg-blue-50/60' : ''}`}
                        >
                          <td className="font-semibold text-slate-900">
                            {v.vendor_name}
                            {v.raw_name && v.raw_name !== v.vendor_name && (
                              <div className="text-[10px] font-normal text-slate-400 truncate max-w-xs">{v.raw_name}</div>
                            )}
                          </td>
                          <td className="text-slate-700">{v.country || '—'}</td>
                          <td className="text-right font-mono">{v.stats.total_awards.toLocaleString('en-IN')}</td>
                          <td className="text-right font-mono font-semibold text-slate-900">
                            {formatInrCrore(v.stats.total_award_value_inr, 2)}
                          </td>
                          <td className="text-right font-mono">{v.stats.linked_tenders}</td>
                          <td className="font-mono text-slate-600">{v.stats.last_award_date || '—'}</td>
                          <td>
                            <button
                              type="button"
                              onClick={() => setSelectedVendorId(v.vendor_id)}
                              className="text-xs font-semibold text-[#0F3264] hover:underline"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {vendorsData && vendorsData.total_pages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs">
                  <button
                    disabled={vendorPage <= 1}
                    onClick={() => setVendorPage((p) => p - 1)}
                    className="btn btn-ghost"
                  >
                    &larr; Previous
                  </button>
                  <span className="font-mono text-slate-600">
                    Page {vendorPage} of {vendorsData.total_pages}
                  </span>
                  <button
                    disabled={vendorPage >= vendorsData.total_pages}
                    onClick={() => setVendorPage((p) => p + 1)}
                    className="btn btn-ghost"
                  >
                    Next &rarr;
                  </button>
                </div>
              )}
            </div>

            {selectedVendorId && (
              <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 space-y-4">
                <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Vendor Profile</div>
                    <h2 className="text-sm font-bold text-slate-900">{vendorDetail?.vendor_name || 'Loading...'}</h2>
                    <p className="text-[11px] text-slate-500">
                      Country: {vendorDetail?.country || '—'} · Tax ID: {vendorDetail?.tax_id || 'Not Recorded'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedVendorId('')}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Close vendor profile"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {vendorDetailLoading || !vendorDetail ? (
                  <div className="p-6 text-center text-xs text-slate-500">Loading vendor awards...</div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded border border-slate-200 bg-slate-50 p-2">
                        <div className="text-[10px] text-slate-500 uppercase">Awards</div>
                        <div className="font-mono font-bold text-slate-900">{vendorDetail.stats.total_awards}</div>
                      </div>
                      <div className="rounded border border-slate-200 bg-slate-50 p-2">
                        <div className="text-[10px] text-slate-500 uppercase">Total INR</div>
                        <div className="font-mono font-bold text-slate-900">{formatInrCrore(vendorDetail.stats.total_award_value_inr, 2)}</div>
                      </div>
                      <div className="rounded border border-slate-200 bg-slate-50 p-2">
                        <div className="text-[10px] text-slate-500 uppercase">Linked Notices</div>
                        <div className="font-mono font-bold text-slate-900">{vendorDetail.stats.linked_tenders}</div>
                      </div>
                    </div>

                    <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded">
                      {vendorDetail.awards.map((a) => (
                        <div key={a.award_id} className="p-2.5 text-xs space-y-1">
                          <div className="flex justify-between font-mono text-[11px]">
                            <span className="font-semibold text-slate-800">{a.award_reference || 'Ref N/A'}</span>
                            <span className="text-slate-500">{a.award_date || 'Date N/A'}</span>
                          </div>
                          <p className="text-slate-700 line-clamp-2">{a.contract_description || 'No description'}</p>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-mono text-slate-800">
                              {formatMoney(a.award_amount, a.currency)} ({formatInrCrore(a.award_amount_inr, 2)})
                            </span>
                            {a.tender_id && (
                              <Link
                                href={`/procurement/contracts/${a.tender_id}`}
                                className="font-semibold text-[#0F3264] hover:underline inline-flex items-center gap-1"
                              >
                                Linked Tender <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DEPARTMENT STATISTICS */}
      {tab === 'departments' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-6 top-6" />
            <input
              type="text"
              value={buyerSearch}
              onChange={(e) => setBuyerSearch(e.target.value)}
              placeholder="Filter procuring departments (e.g., Public Works, Health, Tourism)..."
              className="field pl-9"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden">
            {buyersLoading ? (
              <div className="p-12 flex flex-col items-center text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-[#0F3264] mb-2" />
                <span className="text-xs">Loading department statistics...</span>
              </div>
            ) : buyers.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">No departments match your filter.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left gov-table">
                  <thead>
                    <tr>
                      <th>Procuring Department</th>
                      <th className="text-right">Total Notices</th>
                      <th className="text-right">High &amp; Critical</th>
                      <th className="text-right">Mean Risk Score</th>
                      <th className="text-right">Estimated Tender Value</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {buyers.map((b) => (
                      <tr key={b.buyer_id} className="hover:bg-slate-50">
                        <td className="font-semibold text-slate-900 max-w-sm truncate">{b.buyer_name}</td>
                        <td className="text-right font-mono">{b.stats.total_tenders.toLocaleString('en-IN')}</td>
                        <td className="text-right font-mono font-semibold text-red-700">
                          {b.stats.high_risk_tenders.toLocaleString('en-IN')}
                        </td>
                        <td className="text-right font-mono">
                          {b.stats.total_tenders > 0 ? `${b.stats.avg_risk_score.toFixed(1)}/100` : '—'}
                        </td>
                        <td className="text-right font-mono font-semibold text-slate-900">
                          {formatInrCrore(b.stats.total_estimated_value, 2)}
                        </td>
                        <td>
                          <Link
                            href={`/procurement/contracts?buyer_id=${b.buyer_id}`}
                            className="font-semibold text-[#0F3264] hover:underline whitespace-nowrap"
                          >
                            View Tenders &rarr;
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RELATIONSHIP GRAPH */}
      {tab === 'network' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center gap-3">
            <div className="flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
              {([
                { value: 'auto' as const, label: 'Auto (Recommended)' },
                { value: 'co_award' as const, label: 'Repeat Winners (Co-Award)' },
                { value: 'co_bid' as const, label: 'Co-Bidding Roster' },
              ]).map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setNetMode(m.value)}
                  className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                    netMode === m.value ? 'bg-[#0F3264] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {netMode !== 'co_bid' && (
              <>
                <button
                  type="button"
                  onClick={() => setAssamOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
                    assamOnly ? 'border-[#0F3264] bg-blue-50 text-[#0F3264]' : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Assam Projects Only
                </button>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  Min Projects:
                  <select
                    value={minProjects}
                    onChange={(e) => setMinProjects(Number(e.target.value))}
                    className="field w-16 py-1"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {netData && (
              <div className="ml-auto text-xs font-mono text-slate-600">
                Nodes: <strong>{netData.summary.total_nodes}</strong> · Links: <strong>{netData.summary.total_edges}</strong>
              </div>
            )}
          </div>

          <NetworkGraph height={580} params={netParams} />
        </div>
      )}
    </div>
  );
}

export default function VendorDepartmentPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading Vendor &amp; Department Analysis...</div>}>
      <VendorDepartmentContent />
    </Suspense>
  );
}
