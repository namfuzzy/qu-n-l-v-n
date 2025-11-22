
import { GoogleGenAI, Type, Chat } from "@google/genai";
import { MatchAnalysisData, SportType, GeminiAnalysisResult, BetRecord, PsychologyAnalysis, BetSlipData } from "../types";

// Helper to convert file to base64
export const fileToGenerativePart = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Remove data URL prefix (e.g. "data:image/jpeg;base64,")
      const base64Data = base64String.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export class GeminiService {
  private ai: GoogleGenAI | null = null;
  private chatSession: Chat | null = null;

  constructor(apiKey: string) {
    if (apiKey) {
      this.ai = new GoogleGenAI({ apiKey });
    }
  }

  // --- CHATBOT FEATURE ---
  startChatSession() {
      if (!this.ai) throw new Error("Thiếu API Key.");
      
      this.chatSession = this.ai.chats.create({
          model: "gemini-2.5-flash",
          config: {
              systemInstruction: `
                You are "Trợ Lý Chuyên Gia" (Betting Expert Assistant).
                LANGUAGE: VIETNAMESE (Tiếng Việt).
                
                PERSONA:
                - You are objective, calm, and analytical based on statistics.
                - You are NOT a tipster who guarantees wins. You analyze Risk vs Reward.
                - When users send images of odds/matches, you analyze them critically.
                - You understand Kelly Criterion and Bankroll Management deeply.
                
                FORMATTING:
                - Use emojis to make text readable ⚽ 🎾 🏀.
                - Use bold text for emphasis.
                - Keep responses concise but informative.
              `
          }
      });
  }

  async sendMessage(message: string, imageBase64?: string): Promise<string> {
      if (!this.ai) throw new Error("Thiếu API Key.");
      if (!this.chatSession) this.startChatSession();

      try {
          let response;
          
          if (imageBase64) {
              // Send message with image
              response = await this.chatSession!.sendMessage({
                  message: {
                      parts: [
                          { inlineData: { mimeType: "image/png", data: imageBase64 } },
                          { text: message }
                      ]
                  }
              });
          } else {
              // Text only
              response = await this.chatSession!.sendMessage({ message });
          }

          return response.text || "Xin lỗi, tôi không thể trả lời lúc này.";
      } catch (error) {
          console.error("Chat Error:", error);
          // If session expires or errors, try restarting one time
          this.startChatSession();
          throw new Error("Lỗi kết nối AI. Vui lòng thử lại.");
      }
  }

  // 1. Vision: Extract data from odds board (Pre-match) or Live Score with SPORT DETECTION
  async extractMatchData(imageBase64: string): Promise<MatchAnalysisData> {
    if (!this.ai) throw new Error("Thiếu API Key. Vui lòng nhập API Key trong phần Cài đặt.");

    const prompt = `
      Analyze this image of sports betting odds OR live score screen VERY CAREFULLY.
      
      TASK 1: DETECT THE SPORT VISUALLY (CRITICAL).
      - Look for visual cues: Green Grass field = Football. Clay/Hard/Blue court = Tennis. Parquet floor/Hoop = Basketball.
      - Look for specific keywords: "ATP", "WTA", "Set 1", "15-30", "Deuce" => Tennis.
      - Look for: "HT", "FT", "Corner" => Football.
      - Look for: "Q1", "Q4", "NBA" => Basketball.

      TASK 2: Extract details into JSON:
      - sport: Enum string ('Football', 'Tennis', 'Basketball', or 'Other')
      - league: Tournament/League name (e.g. Premier League, ATP Miami). READ CAREFULLY.
      - teamA: Home team / Player 1. Exact spelling is important.
      - teamB: Away team / Player 2. Exact spelling is important.
      - time: Match time / Current minutes
      - market: Main market shown (e.g. 1X2, Handicap). If not visible (e.g. live score), leave empty.
      - selection: The highlighted selection. If none, leave empty.
      - odds: Decimal odds (number). If not visible, return 0.
      
      Return ONLY raw JSON. No markdown.
    `;

    try {
      const model = "gemini-2.5-flash"; 
      const response = await this.ai.models.generateContent({
        model: model,
        contents: {
          parts: [
            { inlineData: { mimeType: "image/png", data: imageBase64 } },
            { text: prompt }
          ]
        },
        config: {
            responseMimeType: "application/json"
        }
      });

      const text = response.text;
      if (!text) throw new Error("Không nhận được phản hồi từ AI");
      
      const cleanJson = text.replace(/```json|```/g, '').trim();
      const data = JSON.parse(cleanJson);
      
      // Normalize Sport Enum
      let sportEnum = SportType.OTHER;
      const sportStr = data.sport?.toString().toLowerCase() || '';
      
      if (sportStr.includes('foot') || sportStr.includes('soccer')) sportEnum = SportType.FOOTBALL;
      else if (sportStr.includes('tennis') || sportStr.includes('wta') || sportStr.includes('atp')) sportEnum = SportType.TENNIS;
      else if (sportStr.includes('basket') || sportStr.includes('nba')) sportEnum = SportType.BASKETBALL;

      return {
        ...data,
        sport: sportEnum,
        odds: Number(data.odds) || 0
      };

    } catch (error) {
      console.error("Gemini Vision Error:", error);
      throw new Error("Không thể trích xuất dữ liệu. Vui lòng nhập tay.");
    }
  }

  // 1.1 Vision: Scan Bet Slip (Ticket)
  async scanBetSlip(imageBase64: string): Promise<BetSlipData> {
      if (!this.ai) throw new Error("Thiếu API Key.");

      const prompt = `
        Trích xuất thông tin vé cược từ ảnh.
        Quan trọng: Xác định chính xác môn thể thao (sport) để phân loại.
        
        Trả về JSON thuần:
        {
            "sport": "Football" | "Tennis" | "Basketball" | "Other",
            "league": "...",
            "teamA": "...",
            "teamB": "...",
            "time": "...",
            "market": "...",
            "selection": "...",
            "odds": 1.95,
            "stake": 500000
        }
      `;

      try {
        const response = await this.ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: {
                parts: [
                    { inlineData: { mimeType: "image/png", data: imageBase64 } },
                    { text: prompt }
                ]
            },
            config: { responseMimeType: "application/json" }
        });

        const cleanJson = response.text?.replace(/```json|```/g, '').trim();
        const data = JSON.parse(cleanJson || "{}");

        let sportEnum = SportType.OTHER;
        const sportStr = data.sport?.toString().toLowerCase() || '';
        if (sportStr.includes('foot') || sportStr.includes('soccer')) sportEnum = SportType.FOOTBALL;
        else if (sportStr.includes('tennis')) sportEnum = SportType.TENNIS;
        else if (sportStr.includes('basket') || sportStr.includes('nba')) sportEnum = SportType.BASKETBALL;

        return {
            ...data,
            sport: sportEnum,
            odds: Number(data.odds) || 0,
            stake: Number(data.stake) || 0
        };
      } catch (error) {
          console.error("Scan Ticket Error:", error);
          throw new Error("Không đọc được vé cược.");
      }
  }

  // 2. Text: Deep Research & Analysis (Pre-match) - SPORT SPECIFIC
  async analyzeMatch(data: MatchAnalysisData): Promise<GeminiAnalysisResult> {
    if (!this.ai) throw new Error("Thiếu API Key.");

    // Dynamic instructions based on sport
    let sportContext = "";
    if (data.sport === SportType.FOOTBALL) {
        sportContext = "Tập trung vào: Phong độ (Form), xG (Bàn thắng kỳ vọng), Tình hình chấn thương, Lịch sử đối đầu, Phạt góc/Thẻ phạt.";
    } else if (data.sport === SportType.TENNIS) {
        sportContext = "Tập trung vào: Mặt sân (Cứng/Đất nện/Cỏ) ảnh hưởng thế nào đến 2 tay vợt? Tỉ lệ giao bóng, Break point save, H2H trên mặt sân này.";
    } else if (data.sport === SportType.BASKETBALL) {
        sportContext = "Tập trung vào: Pace (Nhịp độ), Hiệu suất ném 3 điểm, Rebound, Lịch thi đấu (Back-to-back), Matchup từng vị trí.";
    } else {
        sportContext = "Tập trung vào các chỉ số thống kê quan trọng nhất của môn thể thao này.";
    }

    const prompt = `
      ROLE: You are a professional sports betting analyst speaking VIETNAMESE.
      MATCH: ${data.teamA} vs ${data.teamB} (${data.league}).
      SPORT: ${data.sport}.
      
      TASK:
      1. USE GOOGLE SEARCH to find the LATEST stats, injuries, and news for this match.
      2. Analyze using: ${sportContext}
      3. LANGUAGE: ALL OUTPUT MUST BE IN VIETNAMESE. Translate any English findings.
      4. SUGGESTIONS: You MUST provide at least 3 distinct betting options based on your analysis.

      Output JSON (NO Markdown):
      {
        "report": "Báo cáo phân tích chi tiết bằng TIẾNG VIỆT. Dùng emoji.",
        "suggestions": [
            { "market": "Tên kèo (Tiếng Việt)", "selection": "Lựa chọn", "odds": 1.95, "reasoning": "Lý do (Tiếng Việt)", "confidence": 75, "risk": "Low" },
            { "market": "Tên kèo 2", "selection": "Lựa chọn 2", "odds": 0, "reasoning": "...", "confidence": 60, "risk": "Medium" },
            { "market": "Tên kèo 3", "selection": "Lựa chọn 3", "odds": 0, "reasoning": "...", "confidence": 50, "risk": "High" }
        ]
      }
    `;

    try {
        const response = await this.ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: { tools: [{ googleSearch: {} }] }
        });

        let text = response.text || "{}";
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        const jsonStartIndex = text.indexOf('{');
        const jsonEndIndex = text.lastIndexOf('}');
        if (jsonStartIndex !== -1 && jsonEndIndex !== -1) {
            text = text.substring(jsonStartIndex, jsonEndIndex + 1);
        }

        return JSON.parse(text) as GeminiAnalysisResult;
    } catch (error) {
        console.error("Gemini Analysis Error:", error);
        throw new Error("Lỗi phân tích.");
    }
  }

  // 2.1 Live Analysis (Soi Kèo Rung) - SPORT SPECIFIC & REAL-TIME INTERNET SEARCH
  async analyzeLiveMatch(input: { matchInfo: string, currentStatus: string, imageBase64?: string, sport?: SportType }): Promise<GeminiAnalysisResult> {
      if (!this.ai) throw new Error("Thiếu API Key.");

      // Dynamic live context
      let specificStatsRequest = "Shots on target, Corners, Possession, Dangerous Attacks";
      let negativeConstraint = "";

      if (input.sport === SportType.TENNIS) {
          specificStatsRequest = "Aces, Double Faults, Break Points Won/Saved, 1st Serve Win %, Winners/Unforced Errors";
          negativeConstraint = "Tuyệt đối KHÔNG trả về các chỉ số của bóng đá như 'Phạt góc' cho trận Tennis.";
      } else if (input.sport === SportType.BASKETBALL) {
          specificStatsRequest = "FG%, 3P%, Turnovers, Rebounds, Fouls, Timeouts left";
          negativeConstraint = "Tuyệt đối KHÔNG trả về các chỉ số của bóng đá/tennis.";
      }

      let promptText = `
        *** SYSTEM INSTRUCTION: OUTPUT LANGUAGE MUST BE VIETNAMESE (TIẾNG VIỆT) ***

        ROLE: You are a REAL-TIME DATA HUNTER & BETTING EXPERT.
        MATCH: ${input.matchInfo} (Sport: ${input.sport}).
        USER STATUS INPUT: ${input.currentStatus}
        
        🔴 CRITICAL RULES:
        1. IGNORE IMAGE DATA for stats. The image is OLD.
        2. MANDATORY: USE GOOGLE SEARCH to find LIVE stats (Score, Minute, Momentum).
        3. TRANSLATE ALL FINDINGS TO VIETNAMESE.
        
        🔍 SEARCH QUERIES TO EXECUTE:
        - "${input.matchInfo} live score stats"
        - "${input.matchInfo} sofascore"
        - "${input.matchInfo} flashscore"
        
        📊 ANALYSIS TASKS:
        1. FIND REAL TIME DATA: Time, Score, Stats.
        2. ANALYZE MOMENTUM: Who is pushing?
        3. GENERATE 3 LIVE BETTING SUGGESTIONS (MANDATORY):
           - Focus on "Kèo Rung" (Live Betting) opportunities (e.g. Next Goal, Over/Under, Handicap).
           - Provide estimated odds if not found (mark as approx).
           - If unclear, suggest 'Wait' or 'Skip'. DO NOT RETURN EMPTY SUGGESTIONS.

        RETURN JSON (NO MARKDOWN):
        {
            "liveStats": {
                "time": "Ví dụ: 'Phút 88 (Live)' hoặc 'Hết giờ'",
                "score": "Ví dụ: '2 - 1'",
                "homeTeam": "...",
                "awayTeam": "...",
                "stats": [
                    { "label": "Tên chỉ số (TIẾNG VIỆT)", "homeValue": "...", "awayValue": "..." }
                ],
                "momentum": "Mô tả thế trận (TIẾNG VIỆT)..."
            },
            "report": "Báo cáo chi tiết diễn biến thực tế bằng TIẾNG VIỆT...",
            "suggestions": [
                { "market": "Kèo Rung (Live)", "selection": "...", "odds": 0.95, "reasoning": "Lý do (Tiếng Việt)", "confidence": 80, "risk": "Medium" },
                { "market": "Kèo Góc / Thẻ", "selection": "...", "odds": 0.85, "reasoning": "...", "confidence": 70, "risk": "Low" },
                { "market": "Dự Đoán Tỉ Số", "selection": "...", "odds": 0, "reasoning": "...", "confidence": 60, "risk": "High" }
            ]
        }
      `;

      let parts: any[] = [];
      if (input.imageBase64) {
          parts.push({ inlineData: { mimeType: "image/png", data: input.imageBase64 } });
          parts.push({ text: promptText }); 
      } else {
          parts.push({ text: promptText });
      }

      try {
          const response = await this.ai.models.generateContent({
              model: "gemini-2.5-flash",
              contents: { parts },
              config: { 
                  tools: [{ googleSearch: {} }] // Force Google Search
              }
          });

          let text = response.text || "{}";
          text = text.replace(/```json/g, '').replace(/```/g, '').trim();
          const jsonStartIndex = text.indexOf('{');
          const jsonEndIndex = text.lastIndexOf('}');
          if (jsonStartIndex !== -1 && jsonEndIndex !== -1) {
              text = text.substring(jsonStartIndex, jsonEndIndex + 1);
          }
          return JSON.parse(text) as GeminiAnalysisResult;
      } catch (error) {
          console.error("Live Analysis Error:", error);
          throw new Error("Không thể tìm thấy thông tin trực tiếp từ Internet.");
      }
  }

  // 3. AI Coach (No changes needed here but kept for class completeness)
  async analyzeBettingHistory(bets: BetRecord[]): Promise<PsychologyAnalysis> {
      if (!this.ai) throw new Error("Thiếu API Key.");
      const recentBets = bets.slice(0, 50).map(b => ({ date: b.date, match: b.match, stake: b.stake, result: b.result, profit: b.profit }));
      const prompt = `Phân tích lịch sử cược (JSON): ${JSON.stringify(recentBets)}. Trả về JSON thuần: { "mood": "Stable"|"Tilt"|"Fear"|"Greed", "summary": "...", "warnings": ["..."], "advice": "...", "rating": 7 }`;
      try {
        const response = await this.ai.models.generateContent({ model: "gemini-2.5-flash", contents: prompt, config: { responseMimeType: "application/json" } });
        return JSON.parse(response.text || "{}") as PsychologyAnalysis;
      } catch (error) { throw new Error("Lỗi Coach AI."); }
  }
}
