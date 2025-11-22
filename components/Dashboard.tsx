
import React, { useState } from 'react';
import { useStore } from '../store';
import { GeminiService } from '../services/geminiService';
import { PsychologyAnalysis, SportType, BetResult } from '../types';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, BarChart, Bar, Cell } from 'recharts';
import { TrendingUp, TrendingDown, Wallet, Activity, Brain, AlertTriangle, CheckCircle, Calendar, Target, BarChart3, Loader2, BrainCircuit } from 'lucide-react';

const Dashboard = () => {
  const { settings, bets } = useStore();
  const [analyzing, setAnalyzing] = useState(false);
  const [coachAnalysis, setCoachAnalysis] = useState<PsychologyAnalysis | null>(null);

  // --- DATA PROCESSING ---

  // 1. Basic Stats
  const completedBets = bets.filter(b => b.result !== BetResult.PENDING);
  const wins = completedBets.filter(b => b.result === BetResult.WIN).length;
  const totalBets = completedBets.length;
  const winRate = totalBets > 0 ? ((wins / totalBets) * 100).toFixed(1) : '0.0';
  const totalProfit = settings.currentBankroll - settings.startBankroll;
  const totalStaked = completedBets.reduce((sum, b) => sum + b.stake, 0);
  const roi = totalStaked > 0 ? ((totalProfit / totalStaked) * 100).toFixed(1) : '0.0';

  // 2. Time-based P/L
  const today = new Date().toDateString();
  const startOfWeek = new Date();
  startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay() + (startOfWeek.getDay() === 0 ? -6 : 1)); // Start Monday
  startOfWeek.setHours(0,0,0,0);
  
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0,0,0,0);

  let profitToday = 0;
  let profitWeek = 0;
  let profitMonth = 0;

  completedBets.forEach(bet => {
      const betDate = new Date(bet.date);
      if (betDate.toDateString() === today) profitToday += bet.profit;
      if (betDate >= startOfWeek) profitWeek += bet.profit;
      if (betDate >= startOfMonth) profitMonth += bet.profit;
  });

  // 3. Chart Data (Bankroll)
  const sortedBets = [...bets].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const profitHistoryData = sortedBets
    .filter(b => b.result !== BetResult.PENDING)
    .reduce((acc, bet) => {
        const lastBalance = acc.length > 0 ? acc[acc.length - 1].balance : settings.startBankroll;
        acc.push({
            date: new Date(bet.date).toLocaleDateString('vi-VN', {day: '2-digit', month: '2-digit'}),
            balance: bet.bankrollAfter
        });
        return acc;
    }, [] as {date: string, balance: number}[]);

    if (profitHistoryData.length === 0) {
        profitHistoryData.push({ date: 'Bắt đầu', balance: settings.startBankroll });
    }

  // 4. Sport Performance Data
  const sportStats = completedBets.reduce((acc, bet) => {
      if (!acc[bet.sport]) acc[bet.sport] = { name: bet.sport, profit: 0, count: 0 };
      acc[bet.sport].profit += bet.profit;
      acc[bet.sport].count += 1;
      return acc;
  }, {} as Record<string, {name: string, profit: number, count: number}>);

  const sportChartData = Object.values(sportStats).map((s: {name: string, profit: number, count: number}) => ({
      ...s,
      displayName: s.name === SportType.FOOTBALL ? 'Bóng Đá' : s.name === SportType.TENNIS ? 'Quần Vợt' : s.name === SportType.BASKETBALL ? 'Bóng Rổ' : 'Khác'
  }));

  // --- HANDLERS ---
  const handleAnalyzeHistory = async () => {
      if (completedBets.length < 3) {
          alert("Bạn cần có ít nhất 3 kèo đã kết thúc để AI phân tích.");
          return;
      }
      setAnalyzing(true);
      try {
          const service = new GeminiService(settings.apiKey);
          const result = await service.analyzeBettingHistory(completedBets);
          setCoachAnalysis(result);
      } catch (error) {
          alert("Lỗi phân tích: " + error);
      } finally {
          setAnalyzing(false);
      }
  };

  const formatMoney = (num: number) => {
      return (num > 0 ? '+' : '') + num.toLocaleString('vi-VN', { maximumFractionDigits: 0 });
  };

  return (
    <div className="space-y-8 animate-fade-in pb-20">
      
      {/* HEADER SUMMARY CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-800 p-5 rounded-xl border border-slate-700 shadow-lg relative overflow-hidden group">
          <div className="flex justify-between items-center z-10 relative">
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider">Vốn Hiện Tại</span>
            <Wallet className="text-cyan-400 w-5 h-5" />
          </div>
          <div className="mt-2 text-2xl md:text-3xl font-bold text-white z-10 relative">
            {settings.currentBankroll.toLocaleString('vi-VN')} <span className="text-sm font-normal text-slate-400">{settings.currency}</span>
          </div>
          <div className="absolute -bottom-4 -right-4 w-24 h-24 bg-cyan-500/10 rounded-full group-hover:bg-cyan-500/20 transition-all"></div>
        </div>

        <div className="bg-slate-800 p-5 rounded-xl border border-slate-700 shadow-lg">
           <div className="flex justify-between items-center">
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider">Tổng Lợi Nhuận</span>
            {totalProfit >= 0 ? <TrendingUp className="text-emerald-400 w-5 h-5" /> : <TrendingDown className="text-rose-400 w-5 h-5" />}
          </div>
          <div className={`mt-2 text-2xl md:text-3xl font-bold ${totalProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formatMoney(totalProfit)}
          </div>
        </div>

        <div className="bg-slate-800 p-5 rounded-xl border border-slate-700 shadow-lg">
          <div className="flex justify-between items-center">
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider">Hiệu Suất ROI</span>
            <Target className="text-violet-400 w-5 h-5" />
          </div>
          <div className={`mt-2 text-2xl md:text-3xl font-bold ${Number(roi) >= 0 ? 'text-violet-400' : 'text-rose-400'}`}>
            {roi}%
          </div>
          <div className="text-xs text-slate-500 mt-1">Trên tổng cược: {totalStaked.toLocaleString('vi-VN')}</div>
        </div>

        <div className="bg-slate-800 p-5 rounded-xl border border-slate-700 shadow-lg">
          <div className="flex justify-between items-center">
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider">Tỉ Lệ Thắng</span>
            <Activity className="text-orange-400 w-5 h-5" />
          </div>
          <div className="mt-2 text-2xl md:text-3xl font-bold text-white">
            {winRate}%
          </div>
          <div className="text-xs text-slate-500 mt-1">{wins} Thắng / {totalBets} Kèo</div>
        </div>
      </div>

      {/* TIME BASED PROFIT GRID */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-900/50 border border-slate-800 p-4 rounded-xl flex items-center justify-between">
              <div>
                  <div className="text-slate-500 text-xs mb-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Hôm Nay</div>
                  <div className={`text-xl font-bold ${profitToday >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatMoney(profitToday)}
                  </div>
              </div>
              <div className={`h-2 w-2 rounded-full ${profitToday >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`}></div>
          </div>
          <div className="bg-slate-900/50 border border-slate-800 p-4 rounded-xl flex items-center justify-between">
              <div>
                  <div className="text-slate-500 text-xs mb-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Tuần Này</div>
                  <div className={`text-xl font-bold ${profitWeek >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatMoney(profitWeek)}
                  </div>
              </div>
              <div className={`h-2 w-2 rounded-full ${profitWeek >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`}></div>
          </div>
          <div className="bg-slate-900/50 border border-slate-800 p-4 rounded-xl flex items-center justify-between">
              <div>
                  <div className="text-slate-500 text-xs mb-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Tháng Này</div>
                  <div className={`text-xl font-bold ${profitMonth >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatMoney(profitMonth)}
                  </div>
              </div>
              <div className={`h-2 w-2 rounded-full ${profitMonth >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`}></div>
          </div>
      </div>

      {/* AI COACH SECTION */}
      <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-xl border border-slate-700 shadow-xl overflow-hidden">
          <div className="p-6 border-b border-slate-700/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                  <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <Brain className="text-purple-400" /> 
                      AI Tâm Lý Chiến & Quản Lý Vốn
                  </h3>
                  <p className="text-slate-400 text-sm mt-1">Phân tích hành vi đặt cược để phát hiện Tilt, Fear, Greed.</p>
              </div>
              <button 
                onClick={handleAnalyzeHistory}
                disabled={analyzing}
                className="bg-purple-600 hover:bg-purple-700 text-white px-5 py-2 rounded-lg font-medium flex items-center gap-2 transition disabled:opacity-50 shadow-lg shadow-purple-500/20"
              >
                  {analyzing ? <Loader2 className="animate-spin w-4 h-4" /> : <BrainCircuit className="w-4 h-4" />}
                  {analyzing ? 'Đang suy nghĩ...' : 'Phân Tích Lịch Sử Của Tôi'}
              </button>
          </div>
          
          {coachAnalysis && (
            <div className="p-6 animate-fade-in bg-slate-900/30">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    <div className="bg-slate-800 p-4 rounded-lg border border-slate-700 text-center">
                        <div className="text-xs text-slate-500 uppercase mb-2">Trạng Thái Tâm Lý</div>
                        <div className={`text-2xl font-bold ${
                            coachAnalysis.mood === 'Stable' ? 'text-emerald-400' : 
                            coachAnalysis.mood === 'Tilt' ? 'text-rose-500 animate-pulse' : 
                            'text-yellow-400'
                        }`}>
                            {coachAnalysis.mood === 'Stable' ? '😎 Ổn Định' : 
                             coachAnalysis.mood === 'Tilt' ? '🤬 Cay Cú (Tilt)' : 
                             coachAnalysis.mood === 'Fear' ? '😨 Sợ Hãi' : '🤑 Tham Lam'}
                        </div>
                    </div>
                    <div className="bg-slate-800 p-4 rounded-lg border border-slate-700 text-center">
                        <div className="text-xs text-slate-500 uppercase mb-2">Điểm Kỷ Luật</div>
                        <div className={`text-4xl font-black ${coachAnalysis.rating >= 8 ? 'text-emerald-400' : coachAnalysis.rating >= 5 ? 'text-yellow-400' : 'text-rose-500'}`}>
                            {coachAnalysis.rating}<span className="text-base font-normal text-slate-500">/10</span>
                        </div>
                    </div>
                    <div className="bg-slate-800 p-4 rounded-lg border border-slate-700">
                         <div className="text-xs text-slate-500 uppercase mb-2">Cảnh Báo Quan Trọng</div>
                         <ul className="space-y-1">
                             {coachAnalysis.warnings.map((w, i) => (
                                 <li key={i} className="text-sm text-rose-300 flex items-start gap-2">
                                     <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {w}
                                 </li>
                             ))}
                             {coachAnalysis.warnings.length === 0 && <li className="text-sm text-emerald-400 flex gap-2"><CheckCircle className="w-4 h-4" /> Không có cảnh báo nguy hiểm.</li>}
                         </ul>
                    </div>
                </div>
                
                <div className="bg-slate-800/50 p-5 rounded-lg border border-slate-700">
                    <h4 className="font-bold text-white mb-2 flex items-center gap-2">💬 Lời Khuyên Của Coach:</h4>
                    <p className="text-slate-300 italic leading-relaxed">"{coachAnalysis.advice}"</p>
                </div>
            </div>
          )}
      </div>

      {/* CHARTS SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* BANKROLL EVOLUTION CHART */}
        <div className="lg:col-span-2 bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-lg">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <TrendingUp className="text-cyan-400 w-5 h-5" /> Tăng Trưởng Vốn
            </h3>
            <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={profitHistoryData}>
                        <defs>
                            <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                        <XAxis dataKey="date" stroke="#64748b" fontSize={12} tickMargin={10} />
                        <YAxis stroke="#64748b" fontSize={12} tickFormatter={(val) => `${(val/1000000).toFixed(1)}M`} domain={['auto', 'auto']} />
                        <Tooltip 
                            formatter={(value: number) => [value.toLocaleString('vi-VN'), "Vốn"]}
                            labelFormatter={(label) => `Ngày: ${label}`}
                            contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', color: '#f8fafc' }}
                        />
                        <Area type="monotone" dataKey="balance" stroke="#06b6d4" strokeWidth={3} fillOpacity={1} fill="url(#colorBalance)" />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>

        {/* SPORT PERFORMANCE CHART */}
        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-lg">
             <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <BarChart3 className="text-emerald-400 w-5 h-5" /> Hiệu Quả Theo Môn
            </h3>
            <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sportChartData} layout="vertical" margin={{ left: 20, right: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
                        <XAxis type="number" hide />
                        <YAxis dataKey="displayName" type="category" width={80} stroke="#94a3b8" fontSize={12} />
                        <Tooltip 
                             cursor={{fill: 'transparent'}}
                             content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                const data = payload[0].payload;
                                return (
                                    <div className="bg-slate-900 border border-slate-700 p-2 rounded shadow-lg">
                                    <p className="text-white font-bold">{data.displayName}</p>
                                    <p className={data.profit >= 0 ? "text-emerald-400" : "text-rose-400"}>
                                        {formatMoney(data.profit)}
                                    </p>
                                    <p className="text-xs text-slate-500">{data.count} kèo</p>
                                    </div>
                                );
                                }
                                return null;
                            }}
                        />
                        <Bar dataKey="profit" radius={[0, 4, 4, 0]}>
                            {sportChartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.profit >= 0 ? '#10b981' : '#f43f5e'} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
      </div>

    </div>
  );
};

export default Dashboard;
