import React, { useState, useEffect, useMemo } from 'react';
import {
  Tractor,
  Cog,
  SprayCan,
  Wheat,
  Wrench,
  Fuel,
  Settings,
  BatteryCharging,
  Search,
  ChevronDown,
  X
} from 'lucide-react';
import api from '../../services/api.js';
import {
  normalizeMachine,
  compareMachineCodes,
  DEFAULT_MACHINE_TYPES,
  MACHINE_STATUSES
} from '../../services/machineryService.js';
import './machineryUsage.css';

// Reference sample rows shown on the Machinery Usage page
const SAMPLE_MACHINERY_ROWS = [
  {
    id: 1,
    machineCode: 'MCH-001',
    machineName: 'Mahindra 575 DI Tractor',
    machineType: 'Tractor',
    registrationNo: 'AP 16 BK 9821',
    purchaseDate: '2024-03-15',
    purchaseCost: 780000,
    currentValue: 650000,
    fuelType: 'Diesel',
    status: 'Available'
  },
  {
    id: 2,
    machineCode: 'MCH-002',
    machineName: 'Rotavator 6 Feet',
    machineType: 'Implements',
    registrationNo: 'REG-ROTA-002',
    purchaseDate: '2024-05-10',
    purchaseCost: 125000,
    currentValue: 105000,
    fuelType: 'PTO Driven',
    status: 'Available'
  },
  {
    id: 3,
    machineCode: 'MCH-003',
    machineName: 'Battery Knapsack Sprayer',
    machineType: 'Sprayer',
    registrationNo: 'REG-SPRAY-01',
    purchaseDate: '2025-01-20',
    purchaseCost: 8500,
    currentValue: 7000,
    fuelType: 'Electric Battery',
    status: 'Available'
  },
  {
    id: 4,
    machineCode: 'MCH-004',
    machineName: 'fdhjkjh',
    machineType: 'Tractor',
    registrationNo: ',MNBV',
    purchaseDate: '2026-11-19',
    purchaseCost: 5678965,
    currentValue: 5678965,
    fuelType: 'Diesel',
    status: 'Available'
  },
  {
    id: 5,
    machineCode: 'MCH-005',
    machineName: 'kjhgfdcvb',
    machineType: 'Tractor',
    registrationNo: 'ADSFGHJK',
    purchaseDate: '2026-11-20',
    purchaseCost: 124567,
    currentValue: 124567,
    fuelType: 'Diesel',
    status: 'Available'
  },
  {
    id: 6,
    machineCode: 'MCH-006',
    machineName: 'Power weeder',
    machineType: 'Power Weeder',
    registrationNo: 'APIOBH1234',
    purchaseDate: '2026-11-23',
    purchaseCost: 800000,
    currentValue: 59999,
    fuelType: 'Diesel',
    status: 'Available'
  }
];

const PAGE_SIZE = 6;

const formatINR = (val) => {
  const num = Number(val) || 0;
  return '₹\u00A0' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const getMachineryIcon = (type = '') => {
  const t = String(type).toLowerCase();
  if (t.includes('rotavator') || t.includes('implement') || t.includes('weeder')) return Cog;
  if (t.includes('sprayer')) return SprayCan;
  if (t.includes('harvester')) return Wheat;
  if (t.includes('tiller') || t.includes('tractor')) return Tractor;
  return Wrench;
};

const getFuelIcon = (fuelType = '') => {
  const f = String(fuelType).toLowerCase();
  if (f.includes('electric') || f.includes('battery')) return BatteryCharging;
  if (f.includes('pto')) return Settings;
  return Fuel;
};

export default function MachineryUsagePage() {
  const [machineryList, setMachineryList] = useState(() =>
    SAMPLE_MACHINERY_ROWS.map((item, idx) => normalizeMachine(item, idx))
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortColumn, setSortColumn] = useState('code');
  const [sortDirection, setSortDirection] = useState('asc');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let mounted = true;
    api
      .get('/api/Machinery')
      .then((res) => {
        if (!mounted) return;
        const rawData = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.items)
            ? res.data.items
            : Array.isArray(res.data?.Items)
              ? res.data.Items
              : Array.isArray(res.data?.data)
                ? res.data.data
                : null;

        if (Array.isArray(rawData) && rawData.length > 0) {
          const normalized = rawData.map((item, idx) => normalizeMachine(item, idx));
          normalized.sort((a, b) => compareMachineCodes(a, b, 'asc'));
          setMachineryList(normalized);
        }
      })
      .catch(() => {
        // Keep sample machinery rows when API is unavailable
      });

    return () => {
      mounted = false;
    };
  }, []);

  const machineTypeOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const item of machineryList) {
      if (item.machineType && !seen.has(item.machineType)) {
        seen.add(item.machineType);
        list.push(item.machineType);
      }
    }
    for (const defType of DEFAULT_MACHINE_TYPES) {
      if (!seen.has(defType)) {
        seen.add(defType);
        list.push(defType);
      }
    }
    return list;
  }, [machineryList]);

  const statusOptions = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const s of MACHINE_STATUSES) {
      if (!seen.has(s)) {
        seen.add(s);
        list.push(s);
      }
    }
    for (const item of machineryList) {
      if (item.status && !seen.has(item.status)) {
        seen.add(item.status);
        list.push(item.status);
      }
    }
    return list;
  }, [machineryList]);

  const handleSort = (col) => {
    if (sortColumn === col) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDirection('asc');
    }
    setPage(1);
  };

  const filteredMachinery = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const filtered = machineryList.filter((m) => {
      if (q) {
        const matches =
          (m.machineName || '').toLowerCase().includes(q) ||
          (m.registrationNo || '').toLowerCase().includes(q) ||
          (m.machineCode || '').toLowerCase().includes(q) ||
          (m.machineType || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (typeFilter !== 'All' && m.machineType !== typeFilter) return false;
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      return true;
    });

    return filtered.slice().sort((a, b) => {
      if (sortColumn === 'code') return compareMachineCodes(a, b, sortDirection);
      if (sortColumn === 'name') {
        const diff = (a.machineName || '').localeCompare(b.machineName || '');
        return sortDirection === 'desc' ? -diff : diff;
      }
      if (sortColumn === 'cost') {
        const diff = (Number(a.purchaseCost) || 0) - (Number(b.purchaseCost) || 0);
        return sortDirection === 'desc' ? -diff : diff;
      }
      return compareMachineCodes(a, b, 'asc');
    });
  }, [machineryList, searchQuery, typeFilter, statusFilter, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(filteredMachinery.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const currentItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredMachinery.slice(start, start + PAGE_SIZE);
  }, [filteredMachinery, safePage]);

  const startEntry = filteredMachinery.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endEntry = Math.min(safePage * PAGE_SIZE, filteredMachinery.length);

  return (
    <div className="mu-page">
      <section className="mu-panel" aria-label="Machinery Usage Directory">
        <div className="mu-toolbar">
          <div className="mu-search-box">
            <Search size={15} className="mu-search-icon" aria-hidden="true" />
            <input
              type="text"
              className="mu-search-input"
              placeholder="Search Machinery by name, registration number, code..."
              aria-label="Search Machinery by name, registration number, code"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="mu-search-clear"
                onClick={() => {
                  setSearchQuery('');
                  setPage(1);
                }}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="mu-filters-wrap">
            <div className="mu-select-wrap">
              <select
                className="mu-select-filter"
                aria-label="Filter by machine type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="All">All Machine Types</option>
                {machineTypeOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="mu-select-arrow" aria-hidden="true" />
            </div>

            <div className="mu-select-wrap">
              <select
                className="mu-select-filter"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="All">All Statuses</option>
                {statusOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="mu-select-arrow" aria-hidden="true" />
            </div>
          </div>
        </div>

        <div className="mu-table-wrap">
          <table className="mu-table">
            <colgroup>
              <col className="mu-col-code" />
              <col className="mu-col-name" />
              <col className="mu-col-type" />
              <col className="mu-col-reg" />
              <col className="mu-col-date" />
              <col className="mu-col-cost" />
              <col className="mu-col-val" />
              <col className="mu-col-fuel" />
            </colgroup>
            <thead>
              <tr>
                <th
                  className="mu-th-sortable"
                  onClick={() => handleSort('code')}
                  title="Sort by Machine Code"
                >
                  CODE {sortColumn === 'code' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th
                  className="mu-th-sortable"
                  onClick={() => handleSort('name')}
                  title="Sort by Machine Name"
                >
                  MACHINE NAME {sortColumn === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th>TYPE</th>
                <th>REGISTRATION NO</th>
                <th>PURCHASE DATE</th>
                <th
                  className="mu-th-sortable"
                  onClick={() => handleSort('cost')}
                  title="Sort by Purchase Cost"
                >
                  PURCHASE COST {sortColumn === 'cost' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th>CURRENT VALUE</th>
                <th>FUEL TYPE</th>
              </tr>
            </thead>
            <tbody>
              {currentItems.length === 0 ? (
                <tr>
                  <td colSpan="8" className="mu-empty-state">
                    <strong>No machinery records found</strong>
                    <p>No agricultural machinery matches your search or filter criteria.</p>
                  </td>
                </tr>
              ) : (
                currentItems.map((m) => {
                  const MachineryIcon = getMachineryIcon(m.machineType);
                  const FuelIcon = getFuelIcon(m.fuelType);

                  return (
                    <tr key={m.id}>
                      <td>
                        <span className="mu-code-badge">{m.machineCode}</span>
                      </td>
                      <td className="mu-td-name">
                        <div className="mu-name-cell">
                          <div className="mu-avatar" aria-hidden="true">
                            <MachineryIcon size={18} strokeWidth={1.8} />
                          </div>
                          <span className="mu-name-text" title={m.machineName}>
                            {m.machineName}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="mu-type-tag">{m.machineType || 'Tractor'}</span>
                      </td>
                      <td>
                        <span className={m.registrationNo ? 'mu-reg-text' : 'mu-unregistered'}>
                          {m.registrationNo || '—'}
                        </span>
                      </td>
                      <td>
                        <span className="mu-date-text">{formatDate(m.purchaseDate)}</span>
                      </td>
                      <td>
                        <span className="mu-amount">{formatINR(m.purchaseCost)}</span>
                      </td>
                      <td>
                        <span className="mu-amount val-amount">{formatINR(m.currentValue)}</span>
                      </td>
                      <td>
                        <span className="mu-fuel-tag">
                          <FuelIcon size={13} strokeWidth={1.8} className="mu-fuel-lucide" aria-hidden="true" />
                          <span>{m.fuelType || 'Diesel'}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mu-table-footer">
          <span className="mu-pagination-info">
            Showing <strong>{startEntry}</strong> to <strong>{endEntry}</strong> of{' '}
            <strong>{filteredMachinery.length}</strong> machines
          </span>
          <div className="mu-pagination-btns">
            <button
              type="button"
              className="mu-page-btn"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="mu-page-indicator">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              className="mu-page-btn"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
