import React, { useState } from 'react';
import { useStore } from '../store';
import { BetResult, SportType } from '../types';
import { Filter } from 'lucide-react';

const History = () => {
  const { bets, updateBetResult } = useStore();
  const [sportFilter, setSportFilter] = useState<SportType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<BetResult | 'ALL'>('ALL');

  const filteredBets = bets.filter(b => {
      const matchSport = sportFilter === 'ALL' || b.sport === sportFilter;
      const matchStatus = statusFilter === 'ALL' || b.result === statusFilter;
      return matchSport && matchStatus;
  });

  const getResultColor = (res: BetResult) => {
      switch(res) {
          case BetResult.WIN: return 'text-emerald-400 bg-emerald-400/10';
          case BetResult.LOSS: return 'text-rose-400 bg-rose-400/10';
          case BetResult.PUSH: return 'text-yellow-400 bg-yellow-400/10';
          default: return 'text-slate-400 bg-slate-400/10';
      }
  };

  const getResultDisplay = (res: BetResult) => {
     switch(res) {
         case BetResult.WIN: return 'THẮNG';
         case BetResult.LOSS: return 'THUA';
         case BetResult.PUSH: return 'HÒA';
         case BetResult.PENDING: return 'CHỜ';
         default: return res;
     }
  };

  const getSportDisplay = (s: string) => {
    const map: Record<string, string> = {
        [SportType.FOOTBALL]: 'Bóng đá',
        [SportType.TENNIS]: 'Quần vợt',
        [SportType.BASKETBALL]: 'Bóng rổ',
        [SportType.OTHER]: 'Khác'
    };
    return map[s] || s;
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-white">Lịch Sử Cược</h2>
        <div className="flex items-center gap-2">
            {/* Sport Filter */}
            <div className="flex items-center gap-2 bg-slate-800 p-2 rounded-lg border border-slate-700">
                <Filter className="w-4 h-4 text-slate-400" />
                <select 
                    value={sportFilter} 
                    onChange={(e) => setSportFilter(e.target.value as any)}
                    className="bg-transparent text-sm text-white border-none outline-none cursor-pointer"
                >
                    <option value="ALL">Tất Cả Môn</option>
                    {Object.values(SportType).map(s => <option key={s} value={s}>{getSportDisplay(s)}</option>)}
                </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-2 bg-slate-800 p-2 rounded-lg border border-slate-700">
                <span className="text-xs text-slate-400 font-bold px-1">TT:</span>
                <select 
                    value={statusFilter} 
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="bg-transparent text-sm text-white border-none outline-none cursor-pointer"
                >
                    <option value="ALL">Tất Cả Trạng Thái</option>
                    <option value={BetResult.PENDING}>Đang Chờ (Pending)</option>
                    <option value={BetResult.WIN}>Đã Thắng</option>
                    <option value={BetResult.LOSS}>Đã Thua</option>
                    <option value={BetResult.PUSH}>Hòa Tiền</option>
                </select>
            </div>
        </div>
      </div>

      {/* Table (Mobile Responsive via Card Layout on small screens could be better, but simple overflow-x for now) */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="bg-slate-900/50 border-b border-slate-700 text-xs uppercase text-slate-400">
                        <th className="p-4">Ngày</th>
                        <th className="p-4">Trận / Chọn</th>
                        <th className="p-4">Vốn Cược / Odds</th>
                        <th className="p-4 text-right">Kết Quả</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50">
                    {filteredBets.length === 0 ? (
                        <tr>
                            <td colSpan={4} className="p-8 text-center text-slate-500">Không tìm thấy dữ liệu cược phù hợp.</td>
                        </tr>
                    ) : filteredBets.map((bet) => (
                        <tr key={bet.id} className="hover:bg-slate-700/30 transition">
                            <td className="p-4 text-sm text-slate-400">
                                {new Date(bet.date).toLocaleDateString('vi-VN')}
                                <div className="text-xs mt-1 opacity-70">{getSportDisplay(bet.sport)}</div>
                            </td>
                            <td className="p-4">
                                <div className="font-medium text-white">{bet.match}</div>
                                <div className="text-sm text-cyan-400">{bet.market}: {bet.selection}</div>
                            </td>
                            <td className="p-4 text-sm text-slate-300">
                                <div>{bet.stake.toLocaleString('vi-VN')}</div>
                                <div className="text-xs text-slate-500">@ {bet.odds}</div>
                            </td>
                            <td className="p-4 text-right">
                                {bet.result === BetResult.PENDING ? (
                                    <div className="flex gap-1 justify-end">
                                        <button onClick={() => updateBetResult(bet.id, BetResult.WIN)} className="px-2 py-1 text-xs bg-emerald-500/20 text-emerald-400 rounded hover:bg-emerald-500/30">W</button>
                                        <button onClick={() => updateBetResult(bet.id, BetResult.LOSS)} className="px-2 py-1 text-xs bg-rose-500/20 text-rose-400 rounded hover:bg-rose-500/30">L</button>
                                        <button onClick={() => updateBetResult(bet.id, BetResult.PUSH)} className="px-2 py-1 text-xs bg-yellow-500/20 text-yellow-400 rounded hover:bg-yellow-500/30">P</button>
                                    </div>
                                ) : (
                                    <span className={`px-2 py-1 rounded text-xs font-bold ${getResultColor(bet.result)}`}>
                                        {getResultDisplay(bet.result)} {bet.profit !== 0 && `(${bet.profit > 0 ? '+' : ''}${bet.profit.toLocaleString('vi-VN', {maximumFractionDigits: 0})})`}
                                    </span>
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
      </div>
    </div>
  );
};

export default History;