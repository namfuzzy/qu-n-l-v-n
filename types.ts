
export enum SportType {
  FOOTBALL = 'Football',
  TENNIS = 'Tennis',
  BASKETBALL = 'Basketball',
  OTHER = 'Other'
}

export enum BetResult {
  WIN = 'WIN',
  LOSS = 'LOSS',
  PUSH = 'PUSH',
  PENDING = 'PENDING'
}

export interface BetRecord {
  id: string;
  date: string;
  sport: SportType;
  match: string;
  market: string;
  selection: string;
  odds: number;
  stake: number;
  result: BetResult;
  profit: number;
  bankrollAfter: number;
  notes?: string;
}

export interface AppSettings {
  currency: string;
  startBankroll: number;
  currentBankroll: number;
  fractionalKelly: number; // e.g., 0.25, 0.5
  lossLimitDaily: number;
  lossLimitWeekly: number;
  lossLimitMonthly: number; // Added Monthly Limit
  apiKey: string;
}

export interface MatchAnalysisData {
  sport: SportType;
  league: string;
  teamA: string;
  teamB: string;
  time: string;
  market: string;
  selection: string;
  odds: number;
  match?: string;
}

export interface BetSlipData extends MatchAnalysisData {
    stake: number; // Detected stake from image
}

export interface BettingSuggestion {
    market: string;
    selection: string;
    odds: number;
    reasoning: string;
    confidence: number; // 1-100
    risk: 'Low' | 'Medium' | 'High';
}

export interface LiveStats {
    time: string; // e.g. "Min 65"
    score: string; // e.g. "1 - 1"
    homeTeam: string;
    awayTeam: string;
    stats: {
        label: string; // e.g. "Possession", "Shots On Target", "Corners"
        homeValue: string | number;
        awayValue: string | number;
    }[];
    momentum: string; // Description of who is dominating
}

export interface GeminiAnalysisResult {
  report: string;
  suggestions: BettingSuggestion[];
  liveStats?: LiveStats; // Optional, only for Live Analysis
}

export interface PsychologyAnalysis {
    mood: 'Stable' | 'Tilt' | 'Fear' | 'Greed';
    summary: string;
    warnings: string[];
    advice: string;
    rating: number; // 1-10 score of discipline
}

export type AnalysisMode = 'PRE_MATCH' | 'SCAN_TICKET' | 'LIVE_ANALYSIS';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  image?: string; // base64 string
  timestamp: number;
  isError?: boolean;
}