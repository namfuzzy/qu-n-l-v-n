
import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../store';
import { BetResult, SportType } from '../types';
import { GeminiService, fileToGenerativePart } from '../services/geminiService';
import { Calculator as CalcIcon, AlertTriangle, TrendingUp, ShieldAlert, Save, ArrowRight, Target, Info, CheckCircle, Camera, Loader2, Upload } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const Calculator = () => {
  const { settings, addBet, bets } = useStore();
  
  // Inputs
  const [odds, setOdds] = useState<string>('');
  const [probability, setProbability] = useState<string>('');
  const [matchName, setMatchName] = useState<string>(''); // For quick save
  
  // AI Scan State
  const [isScanning, setIsScanning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Outputs
  const [results, setResults] = useState<{full: number, fractional: number, amount: number, ev: number} | null>(null);
  const [impliedProb, setImpliedProb] = useState<number>(0);
  
  // Risk Guard State
  const [riskWarning, setRiskWarning] = useState<string | null>(null);
  
  // Simulation Data
  const [simData, setSimData] = useState<any[]>([]);

  useEffect(() => {
    calculate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [odds, probability, settings.fractionalKelly, settings.currentBankroll]);

  // Calculate Daily Loss usage to warn user
  const today = new Date().toDateString();
  const dailyLoss = bets
    .filter(b => new Date(b.date).toDateString() === today && b.result === BetResult.LOSS)
    .reduce((sum, b) => sum + b.stake, 0);
  const remainingDailyLimit = Math.max(0, settings.lossLimitDaily - dailyLoss);

  const calculate = () => {
    // Normalize input
    let o = parseFloat(odds.replace(',', '.'));
    let p = parseFloat(probability.replace('%', ''));

    if (isNaN(o) || o <= 1) {
        setResults(null);
        setImpliedProb(0);
        return;
    }

    // Calculate Implied Probability (Break-even point)
    const implied = (1 / o) * 100;
    setImpliedProb(implied);

    if (isNaN(p) || p <= 0 || p >= 100) {
      setResults(null);
      return;
    }

    // Decimal probability
    const pDecimal = p / 100;
    const qDecimal = 1 - pDecimal;
    const b = o - 1; // net odds

    // Kelly Formula: f* = (bp - q) / b
    const kellyFull = (b * pDecimal - qDecimal) / b;
    
    // EV Calculation (Expected Value)
    // EV = (Probability * Profit) - (Loss Probability * Stake)
    // Normalized to 1 unit stake
    const ev = (pDecimal * b) - qDecimal;

    // Apply user fractional preference
    const kellyFractional = kellyFull * settings.fractionalKelly;

    // If negative, no bet
    if (kellyFull <= 0) {
       setResults({ full: 0, fractional: 0, amount: 0, ev: ev * 100 });
       setSimData([]);
       return;
    }

    const suggestedAmount = Math.floor(settings.currentBankroll * kellyFractional);

    // --- RISK GUARD LOGIC ---
    let warning = null;
    if (suggestedAmount > remainingDailyLimit) {
        warning = `Mức cược gợi ý (${suggestedAmount.toLocaleString()}) vượt quá giới hạn thua lỗ còn lại trong ngày (${remainingDailyLimit.toLocaleString()}). Hãy cân nhắc giảm cược.`;
    }
    if (kellyFractional > 0.05) { // Warning if > 5% bankroll
        warning = warning ? warning + " Ngoài ra, cược > 5% vốn là rất mạo hiểm." : "Cảnh báo: Tỷ lệ cược > 5% vốn là mức rủi ro cao.";
    }
    setRiskWarning(warning);

    setResults({
      full: kellyFull * 100,
      fractional: kellyFractional * 100,
      amount: suggestedAmount,
      ev: ev * 100
    });

    // --- SIMULATION LOGIC (Monte Carlo simplified / Expected Growth) ---
    // Simulate expected growth over 10 bets if edge persists
    const simPoints = [];
    let currentSimBank = settings.currentBankroll;
    simPoints.push({ step: 0, balance: currentSimBank });
    
    // We plot the "Expected Value" path (Theoretical average)
    for(let i = 1; i <= 10; i++) {
        // Expected growth per bet = Bankroll * (1 + f * ev) ? No, simpler geometric growth approx
        // Expected Bankroll_n = Bankroll_0 * (1 + g)^n where g is expected growth rate
        // Let's just simulate the EV addition for visualization simplicity
        const expectedProfit = suggestedAmount * ev; 
        currentSimBank += expectedProfit;
        simPoints.push({ step: i, balance: Math.round(currentSimBank) });
    }
    setSimData(simPoints);
  };

  const handleQuickSave = () => {
      if (!results || results.amount <= 0) return;
      
      const stakeToSave = results.amount > remainingDailyLimit ? remainingDailyLimit : results.amount;
      
      if (confirm(`Xác nhận vào kèo: ${matchName || 'Kèo Mới'} \nSố tiền: ${stakeToSave.toLocaleString()} ${settings.currency}?`)) {
          addBet({
              date: new Date().toISOString(),
              match: matchName || 'Kèo Kelly Thủ Công',
              sport: SportType.OTHER,
              market: 'Kelly Calculated',
              selection: `Odds ${odds} / Win ${probability}%`,
              odds: parseFloat(odds),
              stake: stakeToSave,
              result: BetResult.PENDING,
          });
          alert("Đã vào tiền thành công! Kiểm tra lịch sử.");
          setMatchName('');
      }
  };

  const handleScanImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!settings.apiKey) { alert("Vui lòng cấu hình API Key trong Cài đặt trước."); return; }

      setIsScanning(true);
      try {
          const base64 = await fileToGenerativePart(file);
          const service = new GeminiService(settings.apiKey);
          const data = await service.extractMatchData(base64);

          // Auto-fill logic
          const fullName = `${data.teamA} vs ${data.teamB}`;
          const selectionInfo = data.selection ? ` [${data.selection}]` : '';
          
          setMatchName(fullName + selectionInfo);
          
          if (data.odds && data.odds > 0) {
              setOdds(data.odds.toString());
          } else {
              alert("AI nhận diện được trận đấu nhưng không thấy Odds rõ ràng. Vui lòng nhập Odds thủ công.");
          }

      } catch (err) {
          console.error(err);
          alert("Không thể quét ảnh. Vui lòng thử ảnh rõ nét hơn hoặc nhập tay.");
      } finally {
          setIsScanning(false);
          // Clear input so same file can be selected again
          if(fileInputRef.current) fileInputRef.current.value = '';
      }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-20 animate-fade-in">
      
      {/* LEFT COLUMN: INPUTS */}
      <div className="lg:col-span-1 space-y-6">
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg">
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="bg-cyan-500/20 p-2 rounded-lg">
                        <CalcIcon className="w-6 h-6 text-cyan-400" />
                    </div>
                    <h2 className="text-xl font-bold text-white">Tham Số</h2>
                </div>
                
                {/* AI Scan Button */}
                <button 
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isScanning}
                    className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 text-cyan-400 text-xs font-bold px-3 py-2 rounded-lg transition border border-slate-600"
                >
                    {isScanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                    {isScanning ? 'Đang Đọc...' : 'Quét Ảnh'}
                </button>
                <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    accept="image/*"
                    onChange={handleScanImage}
                />
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-sm text-slate-400 mb-1 block">Tên Trận / Kèo (Tùy chọn)</label>
                <input
                  type="text"
                  value={matchName}
                  onChange={(e) => setMatchName(e.target.value)}
                  placeholder="VD: Man Utd vs Liverpool"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:border-cyan-500 outline-none transition placeholder-slate-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-slate-400 mb-1 block">Odds (Thập phân)</label>
                    <input
                      type="number"
                      value={odds}
                      onChange={(e) => setOdds(e.target.value)}
                      placeholder="1.95"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white font-mono focus:border-cyan-500 outline-none transition placeholder-slate-600"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-slate-400 mb-1 block">Tỉ Lệ Thắng (%)</label>
                    <input
                      type="number"
                      value={probability}
                      onChange={(e) => setProbability(e.target.value)}
                      placeholder="55"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white font-mono focus:border-cyan-500 outline-none transition placeholder-slate-600"
                    />
                  </div>
              </div>

              {/* Implied Probability Helper */}
              {impliedProb > 0 && (
                  <div className="bg-slate-900/50 p-3 rounded-lg border border-slate-700 flex justify-between items-center text-sm">
                      <span className="text-slate-500">Xác suất hòa vốn (Nhà cái):</span>
                      <span className="font-mono text-slate-300">{impliedProb.toFixed(2)}%</span>
                  </div>
              )}
               
               {results && results.ev > 0 && (
                   <div className="bg-emerald-500/10 p-3 rounded-lg border border-emerald-500/30 flex items-center gap-2 text-sm text-emerald-400">
                       <TrendingUp className="w-4 h-4" />
                       Lợi thế (Edge): +{(parseFloat(probability) - impliedProb).toFixed(2)}%
                   </div>
               )}
            </div>
          </div>

          {/* RISK GUARD CARD */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg">
             <div className="flex items-center gap-2 mb-4 text-rose-400">
                 <ShieldAlert className="w-5 h-5" />
                 <h3 className="font-bold">Vệ Sĩ Rủi Ro (Risk Guard)</h3>
             </div>
             <div className="text-sm text-slate-400 mb-3">
                 Hệ thống tự động đối chiếu với Giới hạn thua lỗ trong Cài đặt.
             </div>
             <div className="bg-slate-900 p-3 rounded border border-slate-700 flex justify-between items-center mb-2">
                 <span className="text-xs text-slate-500">Giới hạn ngày còn lại:</span>
                 <span className={`font-mono font-bold ${remainingDailyLimit < 100000 ? 'text-rose-500' : 'text-emerald-400'}`}>
                     {remainingDailyLimit.toLocaleString()} {settings.currency}
                 </span>
             </div>
             {riskWarning && (
                 <div className="bg-rose-500/10 border border-rose-500/30 p-3 rounded text-xs text-rose-300 flex items-start gap-2">
                     <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                     {riskWarning}
                 </div>
             )}
          </div>
      </div>

      {/* RIGHT COLUMN: RESULTS & SIMULATION */}
      <div className="lg:col-span-2 space-y-6">
        
        {/* MAIN RESULTS BOX */}
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg relative overflow-hidden">
             {!results ? (
                 <div className="flex flex-col items-center justify-center h-64 text-slate-500">
                     <Target className="w-12 h-12 mb-3 opacity-20" />
                     <p>Nhập dữ liệu bên trái để tính toán chiến lược.</p>
                     <p className="text-xs mt-2 opacity-50">Hoặc dùng nút "Quét Ảnh" để nhập nhanh.</p>
                 </div>
             ) : (
                 <div className="relative z-10">
                     {results.full <= 0 ? (
                         <div className="text-center py-10">
                             <div className="inline-block p-4 bg-rose-500/10 rounded-full mb-4"><AlertTriangle className="w-8 h-8 text-rose-500" /></div>
                             <h3 className="text-xl font-bold text-rose-400">Không Nên Cược (EV Âm)</h3>
                             <p className="text-slate-400 mt-2">Kèo này không có lợi nhuận trong dài hạn. <br/>Xác suất thắng thực tế thấp hơn xác suất nhà cái đưa ra.</p>
                         </div>
                     ) : (
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                             <div>
                                 <h3 className="text-slate-400 text-sm font-bold uppercase tracking-wider mb-4">Phân Bổ Vốn Tối Ưu</h3>
                                 <div className="space-y-4">
                                     <div className="flex justify-between items-end border-b border-slate-700 pb-2">
                                         <span className="text-slate-400">Kelly Tiêu Chuẩn</span>
                                         <span className="text-xl font-mono text-slate-300">{results.full.toFixed(2)}%</span>
                                     </div>
                                     <div className="flex justify-between items-end border-b border-slate-700 pb-2">
                                         <span className="text-cyan-400 font-bold">Kelly Thực Chiến ({settings.fractionalKelly}x)</span>
                                         <span className="text-2xl font-mono text-cyan-400 font-bold">{results.fractional.toFixed(2)}%</span>
                                     </div>
                                     <div className="pt-2">
                                         <div className="text-xs text-slate-500 mb-1">Số Tiền Gợi Ý</div>
                                         <div className="text-4xl font-bold text-white tracking-tight text-shadow-glow">
                                             {results.amount.toLocaleString()} <span className="text-lg text-slate-500 font-normal">{settings.currency}</span>
                                         </div>
                                     </div>
                                 </div>
                             </div>
                             
                             <div className="flex flex-col justify-between">
                                 <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-700/50">
                                     <h4 className="text-xs text-slate-500 uppercase mb-2 flex items-center gap-1"><Info className="w-3 h-3" /> Tại sao con số này?</h4>
                                     <p className="text-xs text-slate-400 leading-relaxed">
                                         Với lợi thế <strong>{results.ev.toFixed(1)}%</strong>, công thức Kelly đề xuất mức cược này để tối đa hóa tốc độ tăng trưởng vốn mà vẫn giảm thiểu nguy cơ cháy tài khoản.
                                     </p>
                                 </div>
                                 
                                 <button 
                                    onClick={handleQuickSave}
                                    className="w-full mt-4 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold py-3 rounded-lg shadow-lg flex items-center justify-center gap-2 transition transform hover:scale-[1.02]"
                                 >
                                     <Save className="w-5 h-5" /> Vào Tiền & Lưu Ngay
                                 </button>
                             </div>
                         </div>
                     )}
                 </div>
             )}
             {/* Decorative BG */}
             <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
        </div>

        {/* SIMULATION CHART */}
        {results && results.full > 0 && (
            <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg">
                <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                    <TrendingUp className="text-emerald-400 w-4 h-4" /> 
                    Mô Phỏng Tăng Trưởng (Kỳ Vọng 10 Ván)
                </h3>
                <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={simData}>
                            <defs>
                                <linearGradient id="colorSim" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                            <XAxis dataKey="step" stroke="#64748b" fontSize={12} tickFormatter={(val) => `Ván ${val}`} />
                            <YAxis stroke="#64748b" fontSize={12} domain={['auto', 'auto']} tickFormatter={(val) => `${(val/1000000).toFixed(1)}M`} />
                            <Tooltip 
                                formatter={(value: number) => [value.toLocaleString('vi-VN'), "Vốn Dự Kiến"]}
                                labelFormatter={(label) => `Sau ${label} ván cược tương tự`}
                                contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', color: '#f8fafc' }}
                            />
                            <Area type="monotone" dataKey="balance" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorSim)" />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                <p className="text-xs text-slate-500 mt-2 italic text-center">
                    *Biểu đồ thể hiện mức tăng trưởng kỳ vọng trung bình nếu bạn duy trì lợi thế (edge) này liên tục. Thực tế sẽ có biến động (variance).
                </p>
            </div>
        )}
      </div>

    </div>
  );
};

export default Calculator;
