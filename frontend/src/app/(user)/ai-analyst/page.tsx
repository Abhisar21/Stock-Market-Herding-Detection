'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  AiChatResponseData,
  AiHistoryMessage,
  AiStatusData,
  AiToolUsed,
  api,
  ApiClientError,
} from '@/lib/api';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Loader2,
  PlusCircle,
  RefreshCw,
  Send,
  Sparkles,
  User,
  Wrench,
} from 'lucide-react';

const MAX_MESSAGE_CHARS = 1500;
const MAX_HISTORY_MESSAGES = 10;

const SUGGESTED_QUESTIONS = [
  'What does the latest market overview tell us?',
  'Was statistically significant herding detected?',
  'Which sectors show the highest dispersion?',
  'Explain the difference between dispersion regimes and herding.',
  'What does the correlation network reveal?',
  'Explain the SHAP results for the GMM model.',
];

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: AiToolUsed[];
  citations?: string[];
  disclaimer?: string;
  requestStatus?: 'ok' | 'tool_limit_reached';
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="bg-hbdDark border border-hbdBorder px-1.5 py-0.5 rounded font-mono text-[11px] text-hbdCyan"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function AssistantMessageContent({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm text-slate-200 leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-sm font-bold text-white pt-1">
              {renderInlineFormatting(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={idx} className="text-base font-bold text-white pt-1">
              {renderInlineFormatting(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="text-hbdCyan mt-1.5 text-[10px]">•</span>
              <span>{renderInlineFormatting(line.slice(2))}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(line)) {
          const match = line.match(/^(\d+\.)\s+(.*)$/);
          if (match) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-2">
                <span className="text-hbdCyan font-mono text-xs mt-0.5">{match[1]}</span>
                <span>{renderInlineFormatting(match[2])}</span>
              </div>
            );
          }
        }
        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

export default function AiAnalystPage() {
  const [aiStatus, setAiStatus] = useState<AiStatusData | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await api.aiStatus();
      setAiStatus(res.data);
    } catch (err) {
      setAiStatus(null);
      setStatusError(
        err instanceof Error
          ? err.message
          : 'Unable to check AI backend status.'
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendQuestion = useCallback(
    async (questionText: string, appendUserBubble = true) => {
      const trimmed = questionText.trim();
      if (!trimmed || sending || trimmed.length > MAX_MESSAGE_CHARS) return;

      setChatError(null);
      setLastFailedMessage(null);

      // Build backend-compatible history from existing turns (capped to last 10 messages)
      const historyPayload: AiHistoryMessage[] = messages
        .slice(-MAX_HISTORY_MESSAGES)
        .map((m) => ({ role: m.role, content: m.content }));

      if (appendUserBubble) {
        const userMsg: ChatMessage = {
          id: `u-${Date.now()}`,
          role: 'user',
          content: trimmed,
        };
        setMessages((prev) => [...prev, userMsg]);
        setInput('');
      }

      setSending(true);
      try {
        const res = await api.aiChat(trimmed, historyPayload);
        const payload: AiChatResponseData = res.data;
        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: payload.reply,
          toolsUsed: payload.tools_used,
          citations: payload.citations,
          disclaimer: payload.disclaimer,
          requestStatus: payload.request_status,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        let friendly = 'Failed to get a response from the AI Market Research Assistant.';
        if (err instanceof ApiClientError) {
          if (err.httpStatus === 503) {
            friendly =
              'AI assistant is unavailable because the backend LLM API key is not configured (HTTP 503).';
          } else if (err.httpStatus === 429) {
            friendly =
              'Rate limit reached (HTTP 429). Please wait a moment before sending another question.';
          } else {
            friendly = err.message;
          }
        } else if (err instanceof Error) {
          friendly = err.message;
        }
        setChatError(friendly);
        setLastFailedMessage(trimmed);
      } finally {
        setSending(false);
      }
    },
    [messages, sending]
  );

  const handleNewChat = () => {
    setMessages([]);
    setChatError(null);
    setLastFailedMessage(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuestion(input);
    }
  };

  const charsCount = input.length;
  const overLimit = charsCount > MAX_MESSAGE_CHARS;

  return (
    <div className="space-y-4 flex flex-col h-[calc(100vh-11rem)] min-h-[560px]">
      {/* A. Header */}
      <div className="bg-hbdCard border border-hbdBorder rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-hbdIndigo/15 text-hbdIndigo flex items-center justify-center">
            <Sparkles size={20} />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">
              AI Market Research Assistant
            </h1>
            <p className="text-xs text-slate-400">
              Answers research questions using the application&apos;s historical S&amp;P 500 dispersion, herding, liquidity, graph, and SHAP outputs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {statusLoading ? (
            <StatusBadge text="Checking AI Status..." variant="neutral" />
          ) : statusError ? (
            <div className="flex items-center gap-2">
              <StatusBadge text="Backend Unavailable" variant="danger" />
              <button
                type="button"
                onClick={loadStatus}
                className="text-xs text-slate-300 hover:text-white border border-hbdBorder px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={12} /> Retry
              </button>
            </div>
          ) : aiStatus?.configured ? (
            <StatusBadge
              text={`Ready · ${aiStatus.model}`}
              variant="success"
            />
          ) : (
            <StatusBadge
              text={`Key Not Configured · ${aiStatus?.model || 'openai'}`}
              variant="warning"
            />
          )}

          <button
            type="button"
            onClick={handleNewChat}
            disabled={messages.length === 0 && !chatError}
            className="border border-hbdBorder hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <PlusCircle size={14} /> New Chat
          </button>
        </div>
      </div>

      {/* Status Notice when backend unconfigured or unreachable */}
      {!statusLoading && statusError && (
        <div className="bg-hbdRed/10 border border-hbdRed/30 rounded-xl p-3 text-xs text-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-hbdRed flex-shrink-0" />
            <span>{statusError}</span>
          </div>
        </div>
      )}

      {!statusLoading && !statusError && aiStatus && !aiStatus.configured && (
        <div className="bg-hbdAmber/10 border border-hbdAmber/30 rounded-xl p-3 text-xs text-slate-200 flex items-center gap-2">
          <AlertTriangle size={16} className="text-hbdAmber flex-shrink-0" />
          <span>{aiStatus.message}</span>
        </div>
      )}

      {/* B. Chat History Container */}
      <div className="flex-1 bg-hbdCard border border-hbdBorder rounded-xl p-4 overflow-y-auto space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto py-8 space-y-6">
            <div className="w-12 h-12 rounded-xl bg-hbdIndigo/15 border border-hbdIndigo/30 flex items-center justify-center text-hbdIndigo">
              <Bot size={24} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-white">
                Ask a Quantitative Research Question
              </h2>
              <p className="text-xs text-slate-400">
                The assistant queries precomputed S&amp;P 500 metrics, Chang–Cheng–Khorana herding tests, K-Means/GMM regimes, liquidity proxies, correlation networks, and GMM SHAP values.
              </p>
            </div>

            {/* C. Suggested Questions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => sendQuestion(q)}
                  className="bg-hbdDark/70 hover:bg-hbdDark border border-hbdBorder hover:border-hbdIndigo/60 rounded-lg p-3 text-xs text-slate-300 hover:text-white transition-all text-left cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="w-8 h-8 rounded-lg bg-hbdIndigo/20 border border-hbdIndigo/40 flex items-center justify-center flex-shrink-0 text-hbdIndigo mt-0.5">
                    <Bot size={16} />
                  </div>
                )}

                <div
                  className={`max-w-3xl rounded-xl p-4 space-y-3 ${
                    msg.role === 'user'
                      ? 'bg-hbdIndigo/25 border border-hbdIndigo/40 text-white'
                      : 'bg-hbdDark/80 border border-hbdBorder text-slate-200'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <>
                      {msg.requestStatus === 'tool_limit_reached' && (
                        <div className="bg-hbdAmber/10 border border-hbdAmber/30 rounded-lg px-3 py-2 text-xs text-hbdAmber flex items-center gap-2">
                          <AlertTriangle size={14} className="flex-shrink-0" />
                          <span>
                            Tool-call limit reached during this turn; response reflects partial retrieved data.
                          </span>
                        </div>
                      )}

                      <AssistantMessageContent content={msg.content} />

                      {/* D. Tool Activity & Citations */}
                      {((msg.toolsUsed && msg.toolsUsed.length > 0) ||
                        (msg.citations && msg.citations.length > 0)) && (
                        <div className="border-t border-hbdBorder/70 pt-2.5 space-y-2 text-[11px]">
                          {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-slate-400 flex items-center gap-1 mr-1">
                                <Wrench size={11} /> Tools:
                              </span>
                              {msg.toolsUsed.map((t, idx) => (
                                <span
                                  key={`${t.tool}-${idx}`}
                                  className={`font-mono px-2 py-0.5 rounded border ${
                                    t.ok
                                      ? 'bg-hbdCyan/10 text-hbdCyan border-hbdCyan/25'
                                      : 'bg-hbdRed/10 text-hbdRed border-hbdRed/25'
                                  }`}
                                >
                                  {t.tool}
                                </span>
                              ))}
                            </div>
                          )}

                          {msg.citations && msg.citations.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-slate-400 flex items-center gap-1 mr-1">
                                <BookOpen size={11} /> Sources:
                              </span>
                              {msg.citations.map((src) => (
                                <span
                                  key={src}
                                  className="font-mono px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 border border-hbdBorder"
                                >
                                  {src}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {msg.disclaimer && (
                        <p className="text-[11px] text-slate-500 border-t border-hbdBorder/50 pt-2">
                          {msg.disclaimer}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {msg.role === 'user' && (
                  <div className="w-8 h-8 rounded-lg bg-slate-800 border border-hbdBorder flex items-center justify-center flex-shrink-0 text-slate-300 mt-0.5">
                    <User size={16} />
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-3 text-slate-300 text-xs">
                <div className="w-8 h-8 rounded-lg bg-hbdIndigo/20 border border-hbdIndigo/40 flex items-center justify-center text-hbdIndigo">
                  <Loader2 size={16} className="animate-spin" />
                </div>
                <span>Querying precomputed market data &amp; generating response...</span>
              </div>
            )}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Chat Error Banner with Retry */}
      {chatError && (
        <div className="bg-hbdRed/10 border border-hbdRed/30 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-200">
            <AlertTriangle size={16} className="text-hbdRed flex-shrink-0" />
            <span>{chatError}</span>
          </div>
          {lastFailedMessage && (
            <button
              type="button"
              disabled={sending}
              onClick={() => sendQuestion(lastFailedMessage, false)}
              className="bg-hbdCard border border-hbdBorder hover:bg-slate-800 text-slate-200 px-3 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw size={12} /> Retry
            </button>
          )}
        </div>
      )}

      {/* Input Composer */}
      <div className="bg-hbdCard border border-hbdBorder rounded-xl p-3 space-y-2">
        <div className="flex gap-3 items-end">
          <textarea
            aria-label="Ask a market research question"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about S&P 500 dispersion, CSAD herding tests, sectors, liquidity proxies, correlation networks, or SHAP... (Enter to send, Shift+Enter for newline)"
            className="flex-1 bg-hbdDark border border-hbdBorder rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-hbdIndigo resize-none"
          />
          <button
            type="button"
            disabled={sending || !input.trim() || overLimit}
            onClick={() => sendQuestion(input)}
            className="bg-hbdIndigo hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Send size={15} /> Send
          </button>
        </div>
        <div className="flex justify-between items-center text-[11px] text-slate-500 px-1">
          <span>
            History limited to last {MAX_HISTORY_MESSAGES} messages. No investment advice.
          </span>
          <span className={overLimit ? 'text-hbdRed font-semibold' : ''}>
            {charsCount} / {MAX_MESSAGE_CHARS}
          </span>
        </div>
      </div>
    </div>
  );
}
