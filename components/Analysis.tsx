
import React, { useState, useRef, useEffect } from 'react';
import { useStore } from '../store';
import { GeminiService, fileToGenerativePart } from '../services/geminiService';
import { GoogleTTSService } from '../services/ttsService';
import { MatchAnalysisData, SportType, BetResult, BettingSuggestion, AnalysisMode, LiveStats } from '../types';
import { Camera, Upload, Sparkles, CheckCircle, FileText, Loader2, Save, DollarSign, Volume2, Calculator, ArrowDown, StopCircle, MousePointerClick, ScanLine, Radio, Tv, Activity, Trophy, Globe, AlertTriangle } from 'lucide-react';

const Analysis = () => {
  const { settings, addBet } = useStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Mode & Step State
  const [mode, setMode] = useState<AnalysisMode>('PRE_MATCH');
  const [step, setStep] = useState<1|2|3>(1);
  const [loading, setLoading] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  // Data State
  const [matchData, setMatchData] = useState<MatchAnalysisData>({
    sport: SportType.FOOTBALL,
    league: '',
    teamA: '',
    teamB: '',
    time: '',
    market: '',
    selection: '',
    odds: 0
  });

  // Live Analysis State
  const [liveInput, setLiveInput] = useState({
      matchInfo: '',
      status: '', // e.g. Min 65, Score 1-1
      sport: SportType.FOOTBALL // Default live sport
  });
  
  // Result State
  const [reportText, setReportText] = useState<string>('');
  const [suggestions, setSuggestions] = useState<BettingSuggestion[]>([]);
  const [liveStats, setLiveStats] = useState<LiveStats | undefined>(undefined);

  // Audio State
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Save Bet State
  const [saveStake, setSaveStake] = useState<string>('');
  const [saveStatus, setSaveStatus] = useState<BetResult>(BetResult.PENDING);

  // Interactive Kelly State
  const [confidence, setConfidence] = useState<number>(60);
  const [suggestedKellyStake, setSuggestedKellyStake] = useState<number>(0);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState<number | null>(null);

  useEffect(() => {
      return () => { GoogleTTSService.stop(); };
  }, []);

  useEffect(() => {
      if (step === 3 && matchData.odds > 1 && mode !== 'SCAN_TICKET') {
          calculateKelly();
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confidence, matchData.odds, settings.currentBankroll, settings.fractionalKelly, step]);

  // --- HELPERS ---
  const calculateKelly = () => {
      const p = confidence / 100;
      const q = 1 - p;
      const b = matchData.odds - 1;
      if (b <= 0) return;
      let kellyFull = (b * p - q) / b;
      if (kellyFull < 0) kellyFull = 0;
      const kellyFractional = kellyFull * settings.fractionalKelly;
      const amount = Math.floor(settings.currentBankroll * kellyFractional);
      setSuggestedKellyStake(amount);
  };

  const resetState = () => {
      setStep(1);
      setImagePreview(null);
      setReportText('');
      setSuggestions([]);
      setLiveStats(undefined);
      setMatchData({ sport: SportType.FOOTBALL, league: '', teamA: '', teamB: '', time: '', market: '', selection: '', odds: 0 });
      setSaveStake('');
  };

  // --- HANDLERS ---

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setImagePreview(URL.createObjectURL(file));

    try {
      const service = new GeminiService(settings.apiKey);
      const base64 = await fileToGenerativePart(file);
      
      if (mode === 'SCAN_TICKET') {
          const extracted = await service.scanBetSlip(base64);
          setMatchData(extracted);
          setSaveStake(extracted.stake.toString());
          setStep(2); // Go to verify
      } else if (mode === 'LIVE_ANALYSIS') {
          // Auto-detect sport and match info for Live Mode too
          try {
            const extracted = await service.extractMatchData(base64);
            setLiveInput(prev => ({
                ...prev,
                matchInfo: `${extracted.teamA} vs ${extracted.teamB}`,
                sport: extracted.sport
            }));
          } catch (innerErr) {
             console.warn("Live auto-detect failed, defaulting to manual input", innerErr);
          }
          setStep(2); 
      } else {
          // Pre-match
          const extracted = await service.extractMatchData(base64);
          setMatchData(extracted);
          setStep(2);
      }
    } catch (err) {
      alert("Không thể đọc ảnh. Vui lòng nhập tay.");
      setStep(2);
    } finally {
      setLoading(false);
    }
  };

  const runAnalysis = async () => {
    if (!settings.apiKey) { alert("Vui lòng nhập API Key."); return; }
    setLoading(true);
    GoogleTTSService.stop();
    setIsSpeaking(false);

    try {
        const service = new GeminiService(settings.apiKey);
        
        if (mode === 'LIVE_ANALYSIS') {
            let base64 = undefined;
            if (imagePreview) {
                const blob = await fetch(imagePreview).then(r => r.blob());
                base64 = await new Promise<string>((resolve) => {
                    const reader = new FileReader();
                    reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
                    reader.readAsDataURL(blob);
                });
            }

            const result = await service.analyzeLiveMatch({
                matchInfo: liveInput.matchInfo,
                currentStatus: liveInput.status,
                imageBase64: base64,
                sport: liveInput.sport // Pass user selected sport
            });
            setReportText(result.report);
            setSuggestions(result.suggestions || []);
            setLiveStats(result.liveStats);
            setStep(3);
        } else {
            // Pre-match
            const result = await service.analyzeMatch(matchData);
            setReportText(result.report);
            setSuggestions(result.suggestions || []);
            setLiveStats(undefined);
            setStep(3);
        }
        
        setConfidence(60);
        setSelectedSuggestionIdx(null);

    } catch (err) {
        alert("Phân tích thất bại. Vui lòng thử lại.");
        console.error(err);
    } finally {
        setLoading(false);
    }
  };

  const handleSaveBet = () => {
      const stakeAmount = parseFloat(saveStake.replace(/,/g, ''));
      if (isNaN(stakeAmount) || stakeAmount <= 0) { alert("Tiền cược không hợp lệ."); return; }

      addBet({
          sport: matchData.sport,
          match: mode === 'LIVE_ANALYSIS' ? liveInput.matchInfo : (matchData.match || `${matchData.teamA} vs ${matchData.teamB}`),
          market: matchData.market,
          selection: matchData.selection,
          odds: matchData.odds,
          stake: stakeAmount,
          result: saveStatus,
          date: new Date().toISOString()
      });

      alert("Đã lưu kèo thành công!");
      if (mode === 'SCAN_TICKET') resetState();
  };

  const handleSelectSuggestion = (sugg: BettingSuggestion, idx: number) => {
      setMatchData(prev => ({ ...prev, market: sugg.market, selection: sugg.selection, odds: sugg.odds }));
      setConfidence(sugg.confidence);
      setSelectedSuggestionIdx(idx);
      if (mode !== 'SCAN_TICKET') {
          document.getElementById('kelly-calculator')?.scrollIntoView({ behavior: 'smooth' });
      }
  };

  const toggleSpeech = () => {
      if (isSpeaking) { GoogleTTSService.stop(); setIsSpeaking(false); } 
      else { setIsSpeaking(true); GoogleTTSService.speak(reportText, () => setIsSpeaking(false)); }
  };

  // --- RENDERERS ---

  const renderModeSelector = () => (
      <div className="grid grid-cols-3 gap-2 mb-8 p-1 bg-slate-900 rounded-xl border border-slate-800">
          <button 
            onClick={() => { setMode('PRE_MATCH'); resetState(); }}
            className={`flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition ${mode === 'PRE_MATCH' ? 'bg-slate-800 text-cyan-400 shadow-sm' : 'text-slate-500 hover:text-slate-300'}`}
          >
              <Sparkles className="w-4 h-4" /> <span className="hidden md:inline">Trước Trận</span>
          </button>
          <button 
            onClick={() => { setMode('LIVE_ANALYSIS'); resetState(); }}
            className={`flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition ${mode === 'LIVE_ANALYSIS' ? 'bg-slate-800 text-rose-400 shadow-sm' : 'text-slate-500 hover:text-slate-300'}`}
          >
              <Radio className="w-4 h-4" /> <span className="hidden md:inline">Soi Kèo Rung</span>
          </button>
          <button 
            onClick={() => { setMode('SCAN_TICKET'); resetState(); }}
            className={`flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition ${mode === 'SCAN_TICKET' ? 'bg-slate-800 text-emerald-400 shadow-sm' : 'text-slate-500 hover:text-slate-300'}`}
          >
              <ScanLine className="w-4 h-4" /> <span className="hidden md:inline">Quét Vé Cược</span>
          </button>
      </div>
  );

  const renderUploadStep = () => (
    <div className="bg-slate-800 rounded-xl border border-slate-700 p-8 text-center shadow-lg animate-fade-in">
      <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 ${mode === 'LIVE_ANALYSIS' ? 'bg-rose-500/20' : mode === 'SCAN_TICKET' ? 'bg-emerald-500/20' : 'bg-cyan-500/20'}`}>
        {mode === 'LIVE_ANALYSIS' ? <Tv className="w-8 h-8 text-rose-400" /> : mode === 'SCAN_TICKET' ? <ScanLine className="w-8 h-8 text-emerald-400" /> : <Camera className="w-8 h-8 text-cyan-400" />}
      </div>
      
      <h2 className="text-2xl font-bold text-white mb-2">
          {mode === 'PRE_MATCH' ? 'Phân Tích Trước Trận' : mode === 'LIVE_ANALYSIS' ? 'Phân Tích Trận Đấu Trực Tiếp' : 'Tự Động Quét Vé Cược'}
      </h2>
      <p className="text-slate-400 mb-8 max-w-md mx-auto">
          {mode === 'PRE_MATCH' && "Tải lên ảnh bảng kèo hoặc nhập thông tin để AI soi kèo và tính toán Kelly."}
          {mode === 'LIVE_ANALYSIS' && "Tải ảnh Live Score hoặc nhập tên trận đấu. AI sẽ lùng sục Internet để lấy số liệu thực tế."}
          {mode === 'SCAN_TICKET' && "Chụp ảnh vé cược đã đặt. Hệ thống tự trích xuất kèo và tiền để lưu lịch sử."}
      </p>
      
      <div className="flex justify-center gap-4">
        <button 
            onClick={() => fileInputRef.current?.click()}
            className={`text-white font-semibold py-3 px-6 rounded-lg flex items-center gap-2 transition shadow-lg ${mode === 'LIVE_ANALYSIS' ? 'bg-rose-500 hover:bg-rose-600' : mode === 'SCAN_TICKET' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-cyan-500 hover:bg-cyan-600'}`}
        >
            <Upload className="w-5 h-5" />
            {mode === 'LIVE_ANALYSIS' ? 'Up Ảnh Màn Hình' : mode === 'SCAN_TICKET' ? 'Up Ảnh Vé Cược' : 'Tải Ảnh Bảng Kèo'}
        </button>
        <button 
            onClick={() => setStep(2)}
            className="bg-slate-700 hover:bg-slate-600 text-white font-medium py-3 px-6 rounded-lg transition"
        >
            Nhập Tay
        </button>
      </div>
      <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload} />
      {loading && <div className="mt-6 text-slate-300 flex items-center justify-center gap-2"><Loader2 className="animate-spin w-4 h-4" /> Đang xử lý hình ảnh...</div>}
    </div>
  );

  const renderStep2Form = () => {
      if (mode === 'SCAN_TICKET') {
          return (
              <div className="bg-slate-800 rounded-xl border border-emerald-500/30 p-6 shadow-lg max-w-2xl mx-auto">
                  <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2 text-emerald-400"><CheckCircle /> Xác Nhận Vé Cược</h3>
                  <div className="space-y-4">
                       <div>
                           <label className="text-xs text-slate-500">Môn Thể Thao (AI Nhận Diện)</label>
                           <select 
                              value={matchData.sport} 
                              onChange={(e) => setMatchData({...matchData, sport: e.target.value as SportType})}
                              className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-white"
                            >
                                <option value={SportType.FOOTBALL}>Bóng Đá</option>
                                <option value={SportType.TENNIS}>Quần Vợt</option>
                                <option value={SportType.BASKETBALL}>Bóng Rổ</option>
                                <option value={SportType.OTHER}>Khác</option>
                            </select>
                       </div>
                      <div className="bg-slate-900 p-4 rounded border border-slate-700 grid gap-4">
                          <div><label className="text-xs text-slate-500">Trận Đấu</label><input className="w-full bg-transparent text-white font-bold outline-none" value={matchData.match || `${matchData.teamA} vs ${matchData.teamB}`} onChange={e => setMatchData({...matchData, teamA: e.target.value, match: e.target.value})} /></div>
                          <div className="flex gap-4">
                              <div className="flex-1"><label className="text-xs text-slate-500">Cửa Đặt</label><input className="w-full bg-transparent text-white outline-none" value={matchData.selection} onChange={e => setMatchData({...matchData, selection: e.target.value})} /></div>
                              <div className="w-24"><label className="text-xs text-slate-500">Odds</label><input className="w-full bg-transparent text-cyan-400 font-mono outline-none" value={matchData.odds} onChange={e => setMatchData({...matchData, odds: parseFloat(e.target.value)})} /></div>
                          </div>
                      </div>
                      <div>
                          <label className="text-sm text-slate-400">Tiền Cược (Đã đọc từ ảnh)</label>
                          <input type="number" value={saveStake} onChange={e => setSaveStake(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded p-3 text-white text-lg font-bold" />
                      </div>
                      <button onClick={handleSaveBet} className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3 rounded-lg mt-4 flex justify-center gap-2"><Save className="w-5 h-5" /> Lưu Vào Lịch Sử</button>
                  </div>
              </div>
          )
      }

      if (mode === 'LIVE_ANALYSIS') {
          return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <div className="bg-slate-800 rounded-xl border border-rose-500/30 p-6 shadow-lg">
                      <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2 text-rose-400"><Radio className="animate-pulse" /> AI Research Thông Tin Trực Tiếp</h3>
                      <div className="space-y-4">
                          <div>
                              <label className="text-xs text-slate-400">Môn Thể Thao (Đã nhận diện)</label>
                              <select 
                                  value={liveInput.sport} 
                                  onChange={(e) => setLiveInput({...liveInput, sport: e.target.value as SportType})}
                                  className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-white mb-2"
                              >
                                  <option value={SportType.FOOTBALL}>Bóng Đá</option>
                                  <option value={SportType.TENNIS}>Quần Vợt</option>
                                  <option value={SportType.BASKETBALL}>Bóng Rổ</option>
                                  <option value={SportType.OTHER}>Khác</option>
                              </select>
                          </div>
                          <div><label className="text-xs text-slate-400">Tên Trận Đấu (Quan Trọng)</label><input value={liveInput.matchInfo} onChange={e => setLiveInput({...liveInput, matchInfo: e.target.value})} placeholder="VD: Arsenal vs Chelsea" className="w-full bg-slate-900 border border-slate-700 rounded p-3 text-white" /></div>
                          <div><label className="text-xs text-slate-400">Thông tin bổ sung (Tùy chọn)</label><textarea value={liveInput.status} onChange={e => setLiveInput({...liveInput, status: e.target.value})} placeholder="VD: Đang xem trên tivi thấy Arsenal ép sân quá..." className="w-full bg-slate-900 border border-slate-700 rounded p-3 text-white h-32" /></div>
                          <div className="bg-rose-900/20 border border-rose-900/50 p-3 rounded text-xs text-rose-200">
                              <Globe className="inline w-3 h-3 mr-1"/> AI sẽ lùng sục Google để tìm thông số thời gian thực. Dữ liệu trong ảnh cũ sẽ bị bỏ qua.
                          </div>
                          <button onClick={runAnalysis} disabled={loading} className="w-full bg-rose-500 hover:bg-rose-600 text-white font-bold py-3 rounded-lg flex justify-center gap-2 shadow-lg shadow-rose-500/20">{loading ? <Loader2 className="animate-spin" /> : <Globe />} {loading ? 'Đang lùng sục Internet...' : 'Research & Phân Tích Ngay'}</button>
                      </div>
                  </div>
                  <div className="bg-slate-900 rounded-xl border border-slate-800 p-4 flex items-center justify-center">{imagePreview ? <img src={imagePreview} className="max-h-80 rounded" /> : <div className="text-slate-600 text-center"><Tv className="w-12 h-12 mx-auto mb-2 opacity-20" />Ảnh màn hình để lấy tên trận (Dữ liệu cũ sẽ bị bỏ qua)</div>}</div>
              </div>
          )
      }

      // PRE_MATCH DEFAULT
      return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg">
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2"><CheckCircle className="w-5 h-5 text-cyan-400" /> Xác Nhận Thông Tin</h3>
                <div className="space-y-4">
                    <div className="flex items-center gap-2 bg-slate-900/50 p-2 rounded border border-slate-700">
                         <Trophy className="w-4 h-4 text-yellow-400" />
                         <select 
                            value={matchData.sport} 
                            onChange={(e) => setMatchData({...matchData, sport: e.target.value as SportType})}
                            className="bg-transparent border-none text-white text-sm outline-none flex-1 cursor-pointer"
                         >
                            <option value={SportType.FOOTBALL}>Bóng Đá (Football)</option>
                            <option value={SportType.TENNIS}>Quần Vợt (Tennis)</option>
                            <option value={SportType.BASKETBALL}>Bóng Rổ (Basketball)</option>
                            <option value={SportType.OTHER}>Khác</option>
                         </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div><label className="block text-xs text-slate-400 mb-1">Đội A</label><input value={matchData.teamA} onChange={e => setMatchData({...matchData, teamA: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-white" /></div>
                        <div><label className="block text-xs text-slate-400 mb-1">Đội B</label><input value={matchData.teamB} onChange={e => setMatchData({...matchData, teamB: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-white" /></div>
                    </div>
                    <div className="flex gap-2">
                         <input value={matchData.market} onChange={e => setMatchData({...matchData, market: e.target.value})} placeholder="Loại kèo" className="w-1/3 bg-slate-900 border border-slate-700 rounded p-2 text-white" />
                         <input value={matchData.selection} onChange={e => setMatchData({...matchData, selection: e.target.value})} placeholder="Lựa chọn" className="w-2/3 bg-slate-900 border border-slate-700 rounded p-2 text-white" />
                    </div>
                    <div><label className="block text-xs text-slate-400 mb-1">Odds</label><input type="number" value={matchData.odds} onChange={e => setMatchData({...matchData, odds: parseFloat(e.target.value)})} className="w-24 bg-slate-900 border border-slate-700 rounded p-2 text-white" /></div>
                    <div className="flex gap-3 pt-4">
                        <button onClick={runAnalysis} disabled={loading} className="flex-1 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold py-3 rounded-lg flex justify-center gap-2 shadow-lg shadow-cyan-500/20">{loading ? <Loader2 className="animate-spin" /> : <Sparkles className="w-5 h-5" />}{loading ? 'Đang suy nghĩ...' : 'AI Phân Tích'}</button>
                        <button onClick={() => setStep(1)} className="px-4 bg-slate-700 hover:bg-slate-600 rounded-lg text-slate-300">Back</button>
                    </div>
                </div>
            </div>
            <div className="hidden lg:flex bg-slate-900 rounded-xl border border-slate-800 items-center justify-center">{imagePreview ? <img src={imagePreview} className="max-h-80 rounded" /> : <FileText className="w-12 h-12 text-slate-700" />}</div>
        </div>
      );
  };

  const renderLiveStats = () => {
      if (!liveStats) return null;
      return (
          <div className="bg-slate-800 rounded-xl border border-rose-500/30 p-5 mb-6 shadow-lg">
              <div className="flex justify-between items-center mb-4">
                  <h3 className="font-bold text-white flex items-center gap-2"><Radio className="w-4 h-4 text-rose-500 animate-pulse" /> Thống Kê Thời Gian Thực (AI Research)</h3>
                  <div className="flex gap-2">
                       <span className="text-xs bg-emerald-500 text-white px-2 py-1 rounded flex items-center gap-1"><Globe className="w-3 h-3"/> Dữ Liệu Live Internet</span>
                       <span className="text-xs bg-rose-500 text-white px-2 py-1 rounded">{liveStats.time} | {liveStats.score}</span>
                  </div>
              </div>
              
              <div className="flex justify-between text-sm font-bold mb-4 px-4">
                  <span className="text-cyan-400">{liveStats.homeTeam}</span>
                  <span className="text-rose-400">{liveStats.awayTeam}</span>
              </div>

              <div className="space-y-3">
                  {liveStats.stats.map((stat, idx) => (
                      <div key={idx}>
                          <div className="flex justify-between text-xs text-slate-400 mb-1">
                              <span>{stat.homeValue}</span>
                              <span>{stat.label}</span>
                              <span>{stat.awayValue}</span>
                          </div>
                          <div className="flex h-1.5 bg-slate-700 rounded-full overflow-hidden">
                              <div className="bg-cyan-500 h-full" style={{ width: typeof stat.homeValue === 'string' && stat.homeValue.includes('%') ? stat.homeValue : '50%' }}></div>
                              <div className="bg-rose-500 h-full flex-1"></div>
                          </div>
                      </div>
                  ))}
              </div>
              <div className="mt-4 bg-slate-900 p-3 rounded border border-slate-700 text-xs text-slate-300 italic">
                  <Activity className="w-3 h-3 inline mr-1" /> {liveStats.momentum}
              </div>
          </div>
      )
  };

  const renderStep3Results = () => (
      <div className="max-w-4xl mx-auto animate-fade-in space-y-8 pb-20">
          <div>
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-white flex items-center gap-3"><Sparkles className="text-purple-400" /> Kết Quả Phân Tích</h2>
                <button onClick={toggleSpeech} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${isSpeaking ? 'bg-rose-500 animate-pulse text-white' : 'bg-slate-700 text-white hover:bg-slate-600'}`}>{isSpeaking ? <StopCircle className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}{isSpeaking ? 'Dừng' : 'Nghe'}</button>
            </div>

            {mode === 'LIVE_ANALYSIS' && renderLiveStats()}

            <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-2xl">
                <div className="bg-slate-900/50 p-6 rounded-lg border border-slate-700/50 mb-8 whitespace-pre-wrap font-medium text-lg leading-loose text-slate-200">{reportText}</div>
                
                <h3 className="font-bold text-white mb-4 flex items-center gap-2"><Trophy className="w-4 h-4 text-yellow-400" /> Gợi Ý Chiến Thuật</h3>
                {suggestions.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {suggestions.map((sugg, idx) => (
                            <div key={idx} onClick={() => handleSelectSuggestion(sugg, idx)} className={`cursor-pointer rounded-lg border p-4 transition-all hover:shadow-lg hover:scale-[1.02] ${selectedSuggestionIdx === idx ? 'bg-cyan-500/20 border-cyan-500' : 'bg-slate-700/50 border-slate-700'}`}>
                                <div className="flex justify-between items-start mb-2"><span className="text-xs font-bold text-slate-400 uppercase">{sugg.market}</span><span className={`text-xs px-2 py-1 rounded font-bold ${sugg.risk === 'Low' ? 'text-emerald-400 bg-emerald-500/20' : sugg.risk === 'High' ? 'text-rose-400 bg-rose-500/20' : 'text-yellow-400 bg-yellow-500/20'}`}>{sugg.risk} Risk</span></div>
                                <div className="text-lg font-bold text-white mb-1">{sugg.selection}</div>
                                <div className="text-cyan-400 font-mono text-sm mb-3">Odds: {sugg.odds || '?'}</div>
                                <p className="text-xs text-slate-400 line-clamp-3 mb-3">{sugg.reasoning}</p>
                                <div className="flex justify-between border-t border-slate-600/50 pt-3"><span className="text-xs text-slate-500">Tin cậy: {sugg.confidence}%</span><span className="text-xs text-cyan-400 font-bold flex gap-1"><MousePointerClick className="w-3 h-3" /> Chọn</span></div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="bg-slate-700/30 border border-slate-700 p-4 rounded-lg text-slate-400 text-sm flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-yellow-500" />
                        AI không tìm thấy phương án cược cụ thể cho tình huống này (Do thiếu dữ liệu hoặc trận đấu đã an bài).
                    </div>
                )}

                <div className="mt-6 pt-6 border-t border-slate-700 flex justify-between"><span className="text-slate-500 text-sm italic"><CheckCircle className="w-3 h-3 inline mr-1" /> AI Reference Only</span><button onClick={() => setStep(2)} className="text-cyan-400 hover:underline">Phân Tích Lại</button></div>
            </div>
          </div>

          {/* CALCULATOR SECTION FOR ANALYSIS */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
              <div id="kelly-calculator" className="md:col-span-2 bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg">
                  <div className="flex items-center gap-2 mb-4 text-yellow-400"><Calculator className="w-5 h-5" /><h3 className="font-bold text-white">Kelly Calculator</h3></div>
                  <div className="space-y-4">
                      <div className="bg-slate-900 p-3 rounded border border-slate-700"><div className="text-xs text-slate-500">Kèo đang chọn:</div><div className="text-white font-bold">{matchData.selection || "..."}</div></div>
                      <div><label className="text-xs text-slate-400">Độ Tin Cậy: {confidence}%</label><input type="range" min="1" max="99" value={confidence} onChange={(e) => setConfidence(parseInt(e.target.value))} className="w-full h-2 bg-slate-700 rounded-lg accent-cyan-500" /></div>
                      <div className="bg-slate-900 p-4 rounded border border-slate-700 text-center"><div className="text-xs text-slate-500 uppercase">Gợi Ý Cược</div><div className="text-2xl font-bold text-white">{suggestedKellyStake.toLocaleString()} {settings.currency}</div></div>
                      <button onClick={() => { setSaveStake(suggestedKellyStake.toString()); document.getElementById('save-form')?.scrollIntoView({ behavior: 'smooth' }); }} disabled={suggestedKellyStake <= 0} className="w-full py-2 bg-slate-700 hover:bg-slate-600 text-white rounded flex justify-center gap-2"><ArrowDown className="w-4 h-4" /> Áp Dụng</button>
                  </div>
              </div>
              <div id="save-form" className="md:col-span-3 bg-slate-900 rounded-xl border border-cyan-500/30 p-6 shadow-lg">
                  <div className="flex items-center gap-3 mb-4 text-cyan-400"><Save className="w-6 h-6" /><h3 className="text-lg font-bold">Lưu Kèo</h3></div>
                  <div className="space-y-4">
                      <div><label className="text-sm text-slate-400">Số Tiền ({settings.currency})</label><div className="relative"><DollarSign className="absolute left-3 top-3 w-4 h-4 text-slate-500" /><input type="number" value={saveStake} onChange={(e) => setSaveStake(e.target.value)} className="w-full bg-slate-800 border border-slate-700 rounded-lg py-2.5 pl-10 text-white font-mono text-lg" /></div></div>
                      <div><label className="text-sm text-slate-400">Trạng Thái</label><select value={saveStatus} onChange={(e) => setSaveStatus(e.target.value as BetResult)} className="w-full bg-slate-800 border border-slate-700 rounded-lg py-2.5 px-4 text-white"><option value={BetResult.PENDING}>Đang chờ</option><option value={BetResult.WIN}>Thắng</option><option value={BetResult.LOSS}>Thua</option></select></div>
                      <button onClick={handleSaveBet} className="w-full bg-cyan-500 hover:bg-cyan-600 text-white font-bold py-3 rounded-lg shadow-lg shadow-cyan-500/20 flex justify-center gap-2"><Save className="w-5 h-5" /> Lưu Ngay</button>
                  </div>
              </div>
          </div>
      </div>
  );

  return (
    <div>
        {renderModeSelector()}
        {step === 1 && renderUploadStep()}
        {step === 2 && renderStep2Form()}
        {step === 3 && renderStep3Results()}
    </div>
  );
};

export default Analysis;
