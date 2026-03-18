import React, { useState, useRef, useMemo, useEffect } from 'react';
import { 
  Upload, 
  Send, 
  User, 
  Receipt, 
  MessageSquare, 
  ChevronRight, 
  Plus, 
  Trash2,
  Loader2,
  Camera
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { ReceiptData, ReceiptItem, UserTotal, ChatMessage } from './types';
import { parseReceipt, interpretCommand, generateTestReceipt } from './services/ai';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [processingCommand, setProcessingCommand] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleTestReceipt = async () => {
    setGenerating(true);
    try {
      const base64 = await generateTestReceipt();
      setImage(base64);
      setLoading(true);
      setGenerating(false);
      const data = await parseReceipt(base64);
      setReceipt(data);
      setMessages([{ role: 'assistant', content: "I've generated a test receipt for you! You can now assign items by typing commands like 'John had the burger' or 'Alice and Bob shared the fries'." }]);
    } catch (error) {
      console.error("Error generating test receipt:", error);
      setMessages([{ role: 'assistant', content: "Sorry, I had trouble generating the test receipt." }]);
    } finally {
      setGenerating(false);
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      setImage(base64);
      try {
        const data = await parseReceipt(base64);
        setReceipt(data);
        setMessages([{ role: 'assistant', content: "I've parsed your receipt! You can now assign items by typing commands like 'John had the burger' or 'Alice and Bob shared the fries'." }]);
      } catch (error) {
        console.error("Error parsing receipt:", error);
        setMessages([{ role: 'assistant', content: "Sorry, I had trouble parsing that receipt. Please try again with a clearer image." }]);
      } finally {
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !receipt || processingCommand) return;

    const userMessage = input.trim();
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setInput('');
    setProcessingCommand(true);

    try {
      const { assignments } = await interpretCommand(userMessage, receipt.items);
      
      setReceipt(prev => {
        if (!prev) return null;
        const newItems = [...prev.items];
        
        assignments.forEach(assignment => {
          // Find closest matching item
          const itemIndex = newItems.findIndex(item => 
            item.name.toLowerCase().includes(assignment.itemName.toLowerCase()) ||
            assignment.itemName.toLowerCase().includes(item.name.toLowerCase())
          );

          if (itemIndex !== -1) {
            // Add unique users
            const currentUsers = new Set(newItems[itemIndex].assignedTo);
            assignment.users.forEach(user => currentUsers.add(user));
            newItems[itemIndex].assignedTo = Array.from(currentUsers);
          }
        });

        return { ...prev, items: newItems };
      });

      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: assignments.length > 0 
          ? `Got it! I've assigned those items.` 
          : "I couldn't quite figure out which items you meant. Could you be more specific?" 
      }]);
    } catch (error) {
      console.error("Error interpreting command:", error);
      setMessages(prev => [...prev, { role: 'assistant', content: "Something went wrong processing that command." }]);
    } finally {
      setProcessingCommand(false);
    }
  };

  const userTotals = useMemo(() => {
    if (!receipt) return [];
    
    const totals: Record<string, number> = {};
    let assignedSubtotal = 0;

    receipt.items.forEach(item => {
      if (item.assignedTo.length > 0) {
        const share = item.price / item.assignedTo.length;
        item.assignedTo.forEach(user => {
          totals[user] = (totals[user] || 0) + share;
        });
        assignedSubtotal += item.price;
      }
    });

    const taxRate = receipt.subtotal > 0 ? receipt.tax / receipt.subtotal : 0;
    const tipRate = receipt.subtotal > 0 ? receipt.tip / receipt.subtotal : 0;

    return Object.entries(totals).map(([name, subtotal]) => ({
      name,
      subtotal,
      tax: subtotal * taxRate,
      tip: subtotal * tipRate,
      total: subtotal * (1 + taxRate + tipRate)
    }));
  }, [receipt]);

  return (
    <div className="flex flex-col h-screen bg-[#F5F5F0] text-[#141414] font-sans overflow-hidden">
      {/* Header */}
      <header className="h-16 border-b border-[#141414]/10 flex items-center justify-between px-6 bg-white shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-[#141414] rounded-lg flex items-center justify-center">
            <Receipt className="text-white w-5 h-5" />
          </div>
          <h1 className="font-bold text-xl tracking-tight">SplitWise AI</h1>
        </div>
        <div className="flex items-center gap-4">
          {!receipt && (
            <>
              <button 
                onClick={handleTestReceipt}
                disabled={generating || loading}
                className="border border-[#141414]/20 text-[#141414] px-4 py-2 rounded-full text-sm font-medium hover:bg-[#141414]/5 transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                {generating ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
                Test with AI
              </button>
              <button 
                onClick={() => fileInputRef.current?.click()}
                disabled={generating || loading}
                className="bg-[#141414] text-white px-4 py-2 rounded-full text-sm font-medium hover:bg-[#141414]/90 transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <Upload size={16} />
                Upload Receipt
              </button>
            </>
          )}
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
            accept="image/*" 
            className="hidden" 
          />
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden">
        {/* Left Pane: Receipt & Items */}
        <div className="w-1/2 border-r border-[#141414]/10 flex flex-col bg-white overflow-hidden">
          {!receipt ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
              <div className="w-20 h-20 bg-[#F5F5F0] rounded-full flex items-center justify-center mb-6">
                <Camera className="text-[#141414]/40 w-10 h-10" />
              </div>
              <h2 className="text-2xl font-bold mb-2 italic serif">No Receipt Uploaded</h2>
              <p className="text-[#141414]/60 max-w-xs mb-8">
                Upload a photo of your receipt or generate a test one with AI to start splitting costs.
              </p>
              <div className="flex gap-4">
                <button 
                  onClick={handleTestReceipt}
                  disabled={generating || loading}
                  className="border-2 border-[#141414] px-8 py-3 rounded-full font-bold hover:bg-[#141414] hover:text-white transition-all disabled:opacity-50"
                >
                  {generating ? "Generating..." : "Test with AI"}
                </button>
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  disabled={generating || loading}
                  className="bg-[#141414] text-white px-8 py-3 rounded-full font-bold hover:bg-[#141414]/90 transition-all disabled:opacity-50"
                >
                  Choose Image
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Receipt Preview */}
              <div className="h-48 shrink-0 relative overflow-hidden group">
                <img 
                  src={image!} 
                  alt="Receipt" 
                  className="w-full h-full object-cover opacity-50 group-hover:opacity-100 transition-opacity"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent" />
                <div className="absolute bottom-4 left-6">
                  <span className="text-xs font-mono uppercase tracking-widest opacity-50">Receipt Scanned</span>
                  <h3 className="text-lg font-bold">Items List</h3>
                </div>
              </div>

              {/* Items List */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                <AnimatePresence mode="popLayout">
                  {receipt.items.map((item) => (
                    <motion.div 
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={cn(
                        "p-4 rounded-2xl border transition-all",
                        item.assignedTo.length > 0 
                          ? "bg-white border-[#141414]/10" 
                          : "bg-[#F5F5F0] border-transparent"
                      )}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-medium text-lg">{item.name}</span>
                        <span className="font-mono font-bold">${item.price.toFixed(2)}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {item.assignedTo.length > 0 ? (
                          item.assignedTo.map(user => (
                            <span key={user} className="inline-flex items-center gap-1 bg-[#141414] text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full">
                              <User size={10} />
                              {user}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-[#141414]/40 italic">Unassigned</span>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              {/* Totals Summary */}
              <div className="p-6 bg-[#F5F5F0] border-t border-[#141414]/10">
                <div className="flex justify-between text-sm mb-1 opacity-60">
                  <span>Subtotal</span>
                  <span>${(receipt.subtotal || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm mb-1 opacity-60">
                  <span>Tax</span>
                  <span>${(receipt.tax || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm mb-3 opacity-60">
                  <span>Tip</span>
                  <span>${(receipt.tip || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold text-xl">
                  <span className="italic serif">Total</span>
                  <span className="font-mono">${(receipt.total || 0).toFixed(2)}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Pane: Chat & Summary */}
        <div className="w-1/2 flex flex-col bg-[#E4E3E0] overflow-hidden">
          {/* Summary Section */}
          <div className="p-6 shrink-0">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-mono uppercase tracking-widest opacity-50">Who Owes What</h3>
              <span className="text-[10px] bg-[#141414]/10 px-2 py-0.5 rounded-full font-bold">REAL-TIME</span>
            </div>
            
            <div className="grid grid-cols-2 gap-3">
              <AnimatePresence>
                {userTotals.map((user) => (
                  <motion.div 
                    key={user.name}
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="bg-white p-4 rounded-2xl border border-[#141414]/5 shadow-sm"
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-6 h-6 bg-[#141414] rounded-full flex items-center justify-center">
                        <User size={12} className="text-white" />
                      </div>
                      <span className="font-bold truncate">{user.name}</span>
                    </div>
                    <div className="flex justify-between items-end">
                      <div className="text-[10px] opacity-40 leading-tight">
                        Incl. tax/tip
                      </div>
                      <div className="text-xl font-mono font-bold">${user.total.toFixed(2)}</div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {userTotals.length === 0 && (
                <div className="col-span-2 py-8 text-center border-2 border-dashed border-[#141414]/10 rounded-2xl">
                  <p className="text-sm opacity-40 italic">No assignments yet</p>
                </div>
              )}
            </div>
          </div>

          {/* Chat Interface */}
          <div className="flex-1 flex flex-col overflow-hidden bg-white rounded-t-[40px] shadow-2xl">
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {messages.map((msg, i) => (
                <div key={i} className={cn(
                  "flex flex-col",
                  msg.role === 'user' ? "items-end" : "items-start"
                )}>
                  <div className={cn(
                    "max-w-[80%] p-4 rounded-2xl text-sm",
                    msg.role === 'user' 
                      ? "bg-[#141414] text-white rounded-tr-none" 
                      : "bg-[#F5F5F0] text-[#141414] rounded-tl-none"
                  )}>
                    {msg.content}
                  </div>
                </div>
              ))}
              {processingCommand && (
                <div className="flex items-center gap-2 text-xs opacity-40 animate-pulse">
                  <Loader2 size={12} className="animate-spin" />
                  AI is thinking...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleCommand} className="p-6 border-t border-[#141414]/5">
              <div className="relative">
                <input 
                  type="text" 
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={receipt ? "e.g. 'Dhruv had the nachos'" : "Upload a receipt first..."}
                  disabled={!receipt || processingCommand}
                  className="w-full bg-[#F5F5F0] border-none rounded-full py-4 pl-6 pr-14 focus:ring-2 focus:ring-[#141414] transition-all disabled:opacity-50"
                />
                <button 
                  type="submit"
                  disabled={!receipt || processingCommand || !input.trim()}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 bg-[#141414] text-white rounded-full flex items-center justify-center hover:scale-105 transition-transform disabled:opacity-30 disabled:hover:scale-100"
                >
                  <Send size={18} />
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>

      {/* Loading Overlay */}
      <AnimatePresence>
        {loading && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white/80 backdrop-blur-md z-50 flex flex-col items-center justify-center"
          >
            <Loader2 className="w-12 h-12 animate-spin mb-4 text-[#141414]" />
            <h2 className="text-xl font-bold italic serif">Scanning Receipt...</h2>
            <p className="text-sm opacity-60">Our AI is reading the items and prices</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
