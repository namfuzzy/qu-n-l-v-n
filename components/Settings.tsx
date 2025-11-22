
import React, { useState, useRef } from 'react';
import { useStore } from '../store';
import { Save, Key, DollarSign, AlertOctagon, ShieldAlert, TrendingDown, Download, Upload, Database } from 'lucide-react';

const Settings = () => {
  const { settings, updateSettings, resetData, bets, importData } = useStore();
  const [localKey, setLocalKey] = useState(settings.apiKey);
  const [bankroll, setBankroll] = useState(settings.currentBankroll);
  const [fraction, setFraction] = useState(settings.fractionalKelly);
  
  // Risk Limits
  const [dailyLimit, setDailyLimit] = useState(settings.lossLimitDaily);
  const [monthlyLimit, setMonthlyLimit] = useState(settings.lossLimitMonthly || 20000000);

  // File Input Ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSave = () => {
    updateSettings({
        apiKey: localKey,
        currentBankroll: Number(bankroll),
        fractionalKelly: Number(fraction),
        lossLimitDaily: Number(dailyLimit),
        lossLimitMonthly: Number(monthlyLimit)
    });
    alert("Đã lưu cài đặt thành công!");
  };

  const handleExport = () => {
      const data = {
          settings: settings,
          bets: bets,
          exportedAt: new Date().toISOString(),
          version: "1.0"
      };
      
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `quan_ly_von_backup_${new Date().toISOString().slice(0,10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
          const content = event.target?.result as string;
          if (content) {
              if (confirm("Cảnh báo: Việc nhập dữ liệu sẽ GHI ĐÈ lên toàn bộ dữ liệu hiện tại của bạn. Bạn có chắc chắn muốn tiếp tục?")) {
                  const success = importData(content);
                  if (success) {
                      alert("Khôi phục dữ liệu thành công!");
                      // Sync local state with new imported store
                      const parsed = JSON.parse(content);
                      if (parsed.settings) {
                          setBankroll(parsed.settings.currentBankroll);
                          setFraction(parsed.settings.fractionalKelly);
                          setDailyLimit(parsed.settings.lossLimitDaily);
                          setMonthlyLimit(parsed.settings.lossLimitMonthly);
                          setLocalKey(parsed.settings.apiKey);
                      }
                  } else {
                      alert("File không hợp lệ hoặc bị lỗi.");
                  }
              }
          }
      };
      reader.readAsText(file);
      // Reset input value to allow re-importing same file if needed
      if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-fade-in pb-20">
      <h2 className="text-2xl font-bold text-white">Cài Đặt Hệ Thống</h2>

      <div className="space-y-6">
        {/* Gemini API Key */}
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg">
            <div className="flex items-center gap-3 mb-4">
                <Key className="w-5 h-5 text-yellow-400" />
                <h3 className="font-semibold text-white">Khóa API Gemini</h3>
            </div>
            <p className="text-sm text-slate-400 mb-4 h-10">
                Dùng để phân tích trận đấu, hình ảnh và chat với chuyên gia.
            </p>
            <input 
                type="password" 
                value={localKey}
                onChange={(e) => setLocalKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full bg-slate-900 border border-slate-700 rounded p-3 text-white focus:border-cyan-500 outline-none font-mono"
            />
        </div>

        {/* Bankroll Config */}
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg">
            <div className="flex items-center gap-3 mb-4">
                <DollarSign className="w-5 h-5 text-emerald-400" />
                <h3 className="font-semibold text-white">Cấu Hình Vốn</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm text-slate-400 mb-2">Vốn Hiện Tại</label>
                    <div className="relative">
                        <input 
                            type="number" 
                            value={bankroll}
                            onChange={(e) => setBankroll(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-slate-700 rounded p-3 text-white outline-none pl-10"
                        />
                         <span className="absolute left-3 top-3.5 text-slate-500 text-xs">{settings.currency}</span>
                    </div>
                </div>
                <div>
                    <label className="block text-sm text-slate-400 mb-2">Hệ Số Kelly Mặc Định (0.1 - 1.0)</label>
                    <input 
                        type="number" 
                        step="0.05"
                        max="1"
                        min="0.1"
                        value={fraction}
                        onChange={(e) => setFraction(Number(e.target.value))}
                        className="w-full bg-slate-900 border border-slate-700 rounded p-3 text-white outline-none"
                    />
                    <div className="text-xs text-slate-500 mt-1">Khuyên dùng: 0.25 (An toàn) - 0.5 (Tăng trưởng)</div>
                </div>
            </div>
        </div>

        {/* Risk Management Config */}
        <div className="bg-slate-800 rounded-xl border border-rose-500/30 p-6 shadow-lg">
            <div className="flex items-center gap-3 mb-4">
                <ShieldAlert className="w-5 h-5 text-rose-400" />
                <h3 className="font-semibold text-white">Quản Lý Rủi Ro (Stop-Loss)</h3>
            </div>
            <p className="text-sm text-slate-400 mb-6">
                Thiết lập giới hạn thua lỗ (Stop-Loss). Nếu số tiền thua trong Ngày/Tháng vượt quá mức này, 
                hệ thống sẽ cảnh báo đỏ tại <strong>Tính Cược Kelly</strong> và khuyên bạn nên dừng lại.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm text-slate-300 font-bold mb-2 flex items-center gap-2">
                        <TrendingDown className="w-4 h-4 text-rose-400"/> Giới Hạn Thua 1 NGÀY
                    </label>
                    <div className="relative">
                        <input 
                            type="number" 
                            value={dailyLimit}
                            onChange={(e) => setDailyLimit(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-rose-900/50 rounded p-3 text-white outline-none pl-10 focus:border-rose-500"
                        />
                        <span className="absolute left-3 top-3.5 text-slate-500 text-xs">{settings.currency}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">Nên đặt khoảng 5-10% tổng vốn.</div>
                </div>
                <div>
                    <label className="block text-sm text-slate-300 font-bold mb-2 flex items-center gap-2">
                        <AlertOctagon className="w-4 h-4 text-orange-400"/> Giới Hạn Thua 1 THÁNG
                    </label>
                    <div className="relative">
                        <input 
                            type="number" 
                            value={monthlyLimit}
                            onChange={(e) => setMonthlyLimit(Number(e.target.value))}
                            className="w-full bg-slate-900 border border-rose-900/50 rounded p-3 text-white outline-none pl-10 focus:border-rose-500"
                        />
                        <span className="absolute left-3 top-3.5 text-slate-500 text-xs">{settings.currency}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">Nên đặt khoảng 30-50% tổng vốn.</div>
                </div>
            </div>
        </div>

        {/* Data Backup & Restore */}
        <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 shadow-lg">
            <div className="flex items-center gap-3 mb-4">
                <Database className="w-5 h-5 text-cyan-400" />
                <h3 className="font-semibold text-white">Sao Lưu & Khôi Phục Dữ Liệu</h3>
            </div>
            <p className="text-sm text-slate-400 mb-6">
                Xuất dữ liệu ra file JSON để chuyển sang thiết bị khác hoặc lưu trữ an toàn. 
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button 
                    onClick={handleExport}
                    className="bg-slate-700 hover:bg-slate-600 text-white font-medium py-3 rounded-lg flex items-center justify-center gap-2 transition"
                >
                    <Download className="w-4 h-4" /> Xuất Dữ Liệu (Backup)
                </button>
                <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="bg-slate-700 hover:bg-slate-600 text-white font-medium py-3 rounded-lg flex items-center justify-center gap-2 transition"
                >
                    <Upload className="w-4 h-4" /> Nhập Dữ Liệu (Restore)
                </button>
                <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    accept=".json"
                    onChange={handleImport} 
                />
            </div>
        </div>
      </div>

      <div className="flex gap-4 sticky bottom-4 z-10">
        <button 
            onClick={handleSave}
            className="flex-1 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold py-4 rounded-xl shadow-xl flex items-center justify-center gap-2 transition transform active:scale-95"
        >
            <Save className="w-5 h-5" /> Lưu Cài Đặt
        </button>
      </div>

       {/* Danger Zone */}
       <div className="pt-8 border-t border-slate-800 pb-8">
            <button 
                onClick={resetData}
                className="text-rose-500 text-sm flex items-center gap-2 hover:text-rose-400 opacity-70 hover:opacity-100 transition"
            >
                <AlertOctagon className="w-4 h-4" /> Khôi Phục Gốc (Xóa Dữ Liệu)
            </button>
       </div>
    </div>
  );
};

export default Settings;
