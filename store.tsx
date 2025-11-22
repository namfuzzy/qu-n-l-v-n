
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { AppSettings, BetRecord, SportType, BetResult } from './types';

// Hardcoded API Keys
const PRECONFIGURED_API_KEY = 'AIzaSyD_9eNED9nHnDE3WnHj_2yI9hNNVTFhvZA';

// Initial Defaults
const DEFAULT_SETTINGS: AppSettings = {
  currency: 'VND',
  startBankroll: 10000000,
  currentBankroll: 10000000,
  fractionalKelly: 0.5,
  lossLimitDaily: 1000000,
  lossLimitWeekly: 5000000,
  lossLimitMonthly: 20000000, // Default monthly limit
  apiKey: PRECONFIGURED_API_KEY,
};

interface StoreContextType {
  settings: AppSettings;
  updateSettings: (newSettings: Partial<AppSettings>) => void;
  bets: BetRecord[];
  addBet: (bet: Omit<BetRecord, 'id' | 'bankrollAfter' | 'profit'>) => void;
  updateBetResult: (id: string, result: BetResult) => void;
  resetData: () => void;
  importData: (jsonString: string) => boolean; // New import function
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export const StoreProvider = ({ children }: { children?: ReactNode }) => {
  // Load from local storage or defaults
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem('abm_settings');
    let parsed = saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
    
    // Auto-inject keys if they are missing/empty in local storage but we have preconfigured ones
    if (!parsed.apiKey || parsed.apiKey.trim() === '') {
        parsed.apiKey = PRECONFIGURED_API_KEY;
    }

    // Ensure new fields exist if loading old data
    if (parsed.lossLimitMonthly === undefined) {
        parsed.lossLimitMonthly = DEFAULT_SETTINGS.lossLimitMonthly;
    }
    
    return parsed;
  });

  const [bets, setBets] = useState<BetRecord[]>(() => {
    const saved = localStorage.getItem('abm_bets');
    return saved ? JSON.parse(saved) : [];
  });

  // Persistence effects
  useEffect(() => {
    localStorage.setItem('abm_settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem('abm_bets', JSON.stringify(bets));
  }, [bets]);

  const updateSettings = (newSettings: Partial<AppSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
  };

  const addBet = (newBetData: Omit<BetRecord, 'id' | 'bankrollAfter' | 'profit'>) => {
    const newBankroll = settings.currentBankroll - newBetData.stake;
    
    // Auto-calculate profit if result is known immediately
    let profit = 0;
    let finalBankroll = newBankroll;

    if (newBetData.result === BetResult.WIN) {
        profit = newBetData.stake * (newBetData.odds - 1);
        finalBankroll += newBetData.stake + profit;
    } else if (newBetData.result === BetResult.PUSH) {
        finalBankroll += newBetData.stake;
    }

    const newBet: BetRecord = {
      ...newBetData,
      id: crypto.randomUUID(),
      profit: profit,
      bankrollAfter: newBankroll, 
    };

    setBets(prev => [newBet, ...prev]);
    updateSettings({ currentBankroll: newBankroll });
  };

  const updateBetResult = (id: string, result: BetResult) => {
    const betIndex = bets.findIndex(b => b.id === id);
    if (betIndex === -1) return;

    const bet = bets[betIndex];
    if (bet.result !== BetResult.PENDING) return; // Already settled

    let profit = 0;
    let returnAmount = 0;

    if (result === BetResult.WIN) {
      profit = bet.stake * (bet.odds - 1);
      returnAmount = bet.stake + profit;
    } else if (result === BetResult.PUSH) {
      returnAmount = bet.stake;
    } else {
      profit = -bet.stake;
    }

    const updatedBet = { ...bet, result, profit };
    const updatedBets = [...bets];
    updatedBets[betIndex] = updatedBet;

    setBets(updatedBets);
    updateSettings({ currentBankroll: settings.currentBankroll + returnAmount });
  };

  const resetData = () => {
    if(confirm("Bạn có chắc chắn muốn xóa toàn bộ dữ liệu không? Hành động này không thể hoàn tác.")) {
        setSettings(DEFAULT_SETTINGS);
        setBets([]);
    }
  };

  const importData = (jsonString: string): boolean => {
      try {
          const data = JSON.parse(jsonString);
          
          // Basic validation
          if (!data || typeof data !== 'object') return false;
          if (!data.settings || !Array.isArray(data.bets)) return false;

          // Restore
          setSettings(data.settings);
          setBets(data.bets);
          return true;
      } catch (error) {
          console.error("Import Error:", error);
          return false;
      }
  };

  return (
    <StoreContext.Provider value={{ settings, updateSettings, bets, addBet, updateBetResult, resetData, importData }}>
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used within StoreProvider');
  return context;
};
