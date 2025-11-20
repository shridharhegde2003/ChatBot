"use client";

import { useState, useRef, useEffect } from "react";
import { Send, Bot, User, AlertTriangle, Terminal } from "lucide-react";
import { marked } from "marked";
import DOMPurify from "dompurify";

// Configuration
const WEBHOOK_URL = 'https://silent-shadow.app.n8n.cloud/webhook/testn8n';

type Message = {
  id: string;
  role: 'user' | 'ai' | 'system';
  content: string;
  isError?: boolean;
  timestamp: string;
};

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'ai',
      content: "Hello! I'm your AI assistant connected to n8n. How can I help you today?",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Auto-resize textarea
  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userText = input.trim();
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = '48px';

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: userText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const payload = {
        chatInput: userText,
        text: userText,
        prompt: userText,
        message: userText,
        query: userText
      };

      const response = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`Server responded with ${response.status}`);
      }

      const data = await response.json();
      console.log("Raw n8n response:", data);

      // --- NEW PARSING LOGIC START ---

      // Helper to recursively find the text
      const extractText = (obj: any): string => {
        // 1. Handle Array (n8n often returns an array of items)
        if (Array.isArray(obj)) {
          return extractText(obj[0]);
        }

        // 2. If it's a string, it might be a stringified JSON. Try to parse it.
        if (typeof obj === 'string') {
          try {
            // If it looks like a JSON object/array, parse it and recurse
            if (obj.trim().startsWith('{') || obj.trim().startsWith('[')) {
              const parsed = JSON.parse(obj);
              return extractText(parsed);
            }
            return obj; // It's just a normal text string
          } catch (e) {
            return obj; // Parsing failed, return original string
          }
        }

        // 3. TARGET: Check for Gemini Structure { parts: [{ text: "..." }] }
        if (obj?.parts && Array.isArray(obj.parts) && obj.parts[0]?.text) {
          return obj.parts[0].text;
        }

        // 4. Check for common n8n wrapper fields
        // We check these recursively in case the content inside is the Gemini object
        if (obj?.output) return extractText(obj.output);
        if (obj?.message && obj.message !== "Workflow executed successfully") return extractText(obj.message);
        if (obj?.text) return extractText(obj.text);
        if (obj?.content) return extractText(obj.content);
        if (obj?.response) return extractText(obj.response);

        // 5. Fallback: If we have an object but couldn't find text, stringify it (debugging)
        // But if it's the default n8n success message, return a helpful prompt.
        if (obj?.message === "Workflow executed successfully") {
          return "Workflow executed, but no text output was found.";
        }

        return typeof obj === 'object' ? JSON.stringify(obj, null, 2) : String(obj);
      };

      const responseText = extractText(data);

      // --- NEW PARSING LOGIC END ---

      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'ai',
        content: responseText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, aiMsg]);

    } catch (error: any) {
      console.error(error);
      const errorMsg: Message = {
        id: Date.now().toString(),
        role: 'system',
        content: `Error: ${error.message}. Check your internet or n8n URL.`,
        isError: true,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  // Render Markdown safely
  const renderContent = (content: string) => {
    try {
      const rawMarkup = marked.parse(content) as string;
      const cleanMarkup = DOMPurify.sanitize(rawMarkup);
      return { __html: cleanMarkup };
    } catch (e) {
      return { __html: content };
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-4xl h-[85vh] bg-slate-800/75 backdrop-blur-xl border border-slate-700/50 rounded-3xl shadow-2xl flex flex-col overflow-hidden relative">

        {/* Header */}
        <header className="px-8 py-5 border-b border-slate-700/50 flex items-center justify-between bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse shadow-[0_0_12px_rgba(34,197,94,0.8)]"></div>
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-100">AI Assistant</h1>
          </div>
          <div className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-xs text-slate-400 font-medium">
            n8n Connected
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 scroll-smooth">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col max-w-[85%] ${msg.role === 'user' ? 'self-end items-end ml-auto' : 'self-start items-start mr-auto'
                } animate-in fade-in slide-in-from-bottom-2 duration-300`}
            >
              <div
                className={`relative px-6 py-4 rounded-2xl text-[0.95rem] leading-relaxed shadow-lg ${msg.role === 'user'
                  ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white rounded-br-sm'
                  : msg.isError
                    ? 'bg-red-500/10 border border-red-500/20 text-red-200 rounded-bl-sm'
                    : 'bg-slate-700/60 border border-slate-600/30 text-slate-100 rounded-bl-sm'
                  }`}
              >
                {msg.isError && <AlertTriangle className="w-4 h-4 inline mr-2 mb-1" />}
                <div
                  className="prose prose-invert prose-p:leading-relaxed prose-pre:bg-slate-900/50 prose-pre:border prose-pre:border-slate-700/50 max-w-none"
                  dangerouslySetInnerHTML={renderContent(msg.content)}
                />
              </div>
              <span className="text-[0.7rem] text-slate-500 mt-2 mx-1">
                {msg.role === 'user' ? 'You' : msg.role === 'system' ? 'System' : 'AI'} • {msg.timestamp}
              </span>
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center gap-2 p-4 bg-slate-700/30 rounded-2xl w-fit rounded-bl-sm animate-pulse">
              <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
              <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
              <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce"></div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-6 bg-slate-900/80 border-t border-slate-700/50">
          <div className="flex items-end gap-4 bg-slate-800/50 border border-slate-700/50 rounded-2xl p-2 focus-within:border-indigo-500/50 focus-within:bg-slate-800/80 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all duration-300">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              placeholder="Type your message..."
              rows={1}
              className="flex-1 bg-transparent border-none text-slate-100 placeholder-slate-500 focus:ring-0 resize-none py-3 px-4 max-h-32 min-h-[48px]"
              disabled={isLoading}
            />
            <button
              onClick={sendMessage}
              disabled={!input.trim() || isLoading}
              className="p-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 active:scale-95 shadow-lg shadow-indigo-500/20"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
