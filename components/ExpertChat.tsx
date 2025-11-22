
import React, { useState, useRef, useEffect } from 'react';
import { useStore } from '../store';
import { GeminiService, fileToGenerativePart } from '../services/geminiService';
import { GoogleTTSService } from '../services/ttsService';
import { ChatMessage } from '../types';
import { Send, Image as ImageIcon, User, Bot, Loader2, Trash2, X, Volume2, StopCircle } from 'lucide-react';

const ExpertChat = () => {
  const { settings } = useStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  
  // Ref for auto-scrolling
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Persist Service Instance
  const serviceRef = useRef<GeminiService | null>(null);

  useEffect(() => {
      if (!serviceRef.current && settings.apiKey) {
          serviceRef.current = new GeminiService(settings.apiKey);
      }
  }, [settings.apiKey]);

  // Cleanup audio on unmount
  useEffect(() => {
      return () => { GoogleTTSService.stop(); };
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
          setImageFile(file);
          setImagePreview(URL.createObjectURL(file));
      }
  };

  const clearImage = () => {
      setImageFile(null);
      setImagePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const toggleSpeech = (text: string, id: string) => {
      if (speakingMessageId === id) {
          GoogleTTSService.stop();
          setSpeakingMessageId(null);
      } else {
          // Stop any previous audio
          GoogleTTSService.stop();
          setSpeakingMessageId(id);
          GoogleTTSService.speak(text, () => setSpeakingMessageId(null));
      }
  };

  const handleSend = async () => {
      if ((!input.trim() && !imageFile) || isLoading) return;
      if (!serviceRef.current) {
          alert("Vui lòng cấu hình API Key trước.");
          return;
      }

      // Stop audio if speaking
      if (speakingMessageId) {
          GoogleTTSService.stop();
          setSpeakingMessageId(null);
      }

      const userMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'user',
          text: input,
          image: imagePreview || undefined,
          timestamp: Date.now()
      };

      setMessages(prev => [...prev, userMsg]);
      setInput('');
      setIsLoading(true);

      // Prepare payload
      let imageBase64: string | undefined = undefined;
      if (imageFile) {
          try {
              imageBase64 = await fileToGenerativePart(imageFile);
          } catch (e) {
              console.error(e);
          }
          clearImage(); // Clear after sending
      }

      try {
          const responseText = await serviceRef.current.sendMessage(userMsg.text, imageBase64);
          
          const botMsg: ChatMessage = {
              id: crypto.randomUUID(),
              role: 'model',
              text: responseText,
              timestamp: Date.now()
          };
          setMessages(prev => [...prev, botMsg]);

      } catch (error) {
          const errorMsg: ChatMessage = {
              id: crypto.randomUUID(),
              role: 'model',
              text: "Xin lỗi, đã có lỗi xảy ra khi kết nối với chuyên gia. Vui lòng thử lại.",
              timestamp: Date.now(),
              isError: true
          };
          setMessages(prev => [...prev, errorMsg]);
      } finally {
          setIsLoading(false);
      }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          handleSend();
      }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-2xl animate-fade-in">
      {/* Header */}
      <div className="bg-slate-800 p-4 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-3">
              <div className="bg-gradient-to-tr from-cyan-500 to-blue-600 p-2 rounded-lg">
                  <Bot className="text-white w-5 h-5" />
              </div>
              <div>
                  <h3 className="font-bold text-white">Trợ Lý Chuyên Gia</h3>
                  <p className="text-xs text-slate-400 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> Online (Gemini 2.5)
                  </p>
              </div>
          </div>
          <button onClick={() => setMessages([])} className="text-slate-500 hover:text-rose-400 transition" title="Xóa lịch sử">
              <Trash2 className="w-5 h-5" />
          </button>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-950/50 scroll-smooth">
          {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-slate-500 opacity-50">
                  <Bot className="w-16 h-16 mb-4" />
                  <p className="text-center">Hãy hỏi tôi về kèo, gửi ảnh bảng cược,<br/> hoặc nhờ phân tích chiến thuật.</p>
              </div>
          )}
          
          {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] md:max-w-[75%] rounded-2xl p-4 ${
                      msg.role === 'user' 
                      ? 'bg-cyan-600 text-white rounded-br-none' 
                      : msg.isError 
                        ? 'bg-rose-900/50 border border-rose-500 text-rose-200' 
                        : 'bg-slate-800 border border-slate-700 text-slate-200 rounded-bl-none'
                  }`}>
                      {/* Image in message */}
                      {msg.image && (
                          <img src={msg.image} alt="Upload" className="max-w-full rounded-lg mb-2 border border-white/20" />
                      )}
                      
                      {/* Text content */}
                      <div className="whitespace-pre-wrap leading-relaxed text-sm md:text-base">
                          {msg.text}
                      </div>
                      
                      {/* Timestamp & TTS for Model */}
                      <div className="flex items-center justify-between mt-2 gap-4">
                          {msg.role === 'model' && !msg.isError ? (
                              <button 
                                  onClick={() => toggleSpeech(msg.text, msg.id)}
                                  className={`flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full transition ${
                                      speakingMessageId === msg.id 
                                      ? 'bg-cyan-500/20 text-cyan-400' 
                                      : 'bg-slate-700/50 text-slate-400 hover:bg-slate-700 hover:text-white'
                                  }`}
                              >
                                  {speakingMessageId === msg.id ? <StopCircle className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                                  {speakingMessageId === msg.id ? 'Dừng đọc' : 'Nghe'}
                              </button>
                          ) : <div></div>}

                          <div className={`text-[10px] ${msg.role === 'user' ? 'text-cyan-200' : 'text-slate-500'}`}>
                              {new Date(msg.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                          </div>
                      </div>
                  </div>
              </div>
          ))}
          {isLoading && (
              <div className="flex justify-start">
                  <div className="bg-slate-800 rounded-2xl p-4 rounded-bl-none flex items-center gap-2 text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin" /> Chuyên gia đang suy nghĩ...
                  </div>
              </div>
          )}
          <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="bg-slate-800 p-4 border-t border-slate-700">
          {imagePreview && (
              <div className="flex items-center gap-2 mb-2 p-2 bg-slate-900 rounded-lg w-fit border border-slate-700">
                  <img src={imagePreview} className="h-12 w-12 object-cover rounded" />
                  <div className="text-xs text-slate-300 max-w-[150px] truncate">{imageFile?.name}</div>
                  <button onClick={clearImage} className="text-slate-500 hover:text-rose-400"><X className="w-4 h-4" /></button>
              </div>
          )}
          
          <div className="flex items-end gap-2">
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="p-3 text-slate-400 hover:text-cyan-400 hover:bg-slate-700 rounded-xl transition"
                title="Gửi ảnh"
              >
                  <ImageIcon className="w-6 h-6" />
              </button>
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleImageSelect} />
              
              <textarea 
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyPress}
                  placeholder="Hỏi về kèo này, hoặc gửi ảnh để phân tích..."
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl p-3 text-white outline-none focus:border-cyan-500 resize-none max-h-32 min-h-[50px]"
                  rows={1}
              />
              
              <button 
                  onClick={handleSend}
                  disabled={isLoading || (!input.trim() && !imageFile)}
                  className="p-3 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                  <Send className="w-5 h-5" />
              </button>
          </div>
      </div>
    </div>
  );
};

export default ExpertChat;
