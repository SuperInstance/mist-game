'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Sparkline from './Sparkline';
import { QuiltFeedState, postChat, fetchDashboard } from './quiltClient';
import { QUILT_CELL_IDS, QUILT_CELLS } from '@/lib/mist/quiltSheet';

interface Message {
  id: string;
  role: 'user' | 'guide';
  text: string;
  cached?: boolean;
  sparklines?: Record<string, Array<{ t: number; v: number }>>;
}

const SUGGESTIONS = [
  'What is happening right now?',
  'Why did the sheep scatter?',
  'What will happen next?',
  'What does the score cell eat?',
];

export default function ChatTab({ feed }: { feed: QuiltFeedState }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [displayedText, setDisplayedText] = useState('');
  const [typewriterRunning, setTypewriterRunning] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const typewriterTimerRef = useRef<number>(0);

  const handleSendMessage = useCallback(
    async (question: string) => {
      if (!question.trim()) return;

      const userMsg: Message = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: question,
      };
      setMessages(prev => [...prev, userMsg]);
      setInput('');
      setIsLoading(true);
      setDisplayedText('');
      setTypewriterRunning(false);

      try {
        const { answer, cached } = await postChat(question);

        // Extract mentioned cell IDs
        const mentionedIds = QUILT_CELL_IDS.filter(id => answer.includes(id));
        let sparklines: Record<string, Array<{ t: number; v: number }>> = {};

        if (mentionedIds.length > 0) {
          try {
            const dashboard = await fetchDashboard(mentionedIds.slice(0, 3), 60);
            // Filter to only numeric series (exclude arrays like flock.px)
            for (const [cellId, series] of Object.entries(dashboard)) {
              if (series.length > 0 && typeof series[0].v === 'number') {
                sparklines[cellId] = (series ?? []).filter((p): p is { t: number; v: number } => typeof p?.v === 'number');
              }
            }
          } catch {
            /* dashboard fetch failed */
          }
        }

        const guideMsg: Message = {
          id: `guide-${Date.now()}`,
          role: 'guide',
          text: answer,
          cached,
          sparklines,
        };
        setMessages(prev => [...prev, guideMsg]);
        setDisplayedText('');
        setTypewriterRunning(true);
      } catch (e) {
        const errorMsg: Message = {
          id: `error-${Date.now()}`,
          role: 'guide',
          text: `Sorry, I got confused. Try asking again? (${e instanceof Error ? e.message : 'unknown error'})`,
        };
        setMessages(prev => [...prev, errorMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // Typewriter effect on latest guide message
  useEffect(() => {
    if (!typewriterRunning) return;

    const lastGuideMsg = [...messages].reverse().find(m => m.role === 'guide');
    if (!lastGuideMsg) return;

    let charIndex = 0;
    const text = lastGuideMsg.text;

    const typeChar = () => {
      if (charIndex < text.length) {
        setDisplayedText(text.slice(0, charIndex + 1));
        charIndex++;
        typewriterTimerRef.current = window.setTimeout(typeChar, 18);
      } else {
        setTypewriterRunning(false);
      }
    };

    typeChar();

    return () => {
      if (typewriterTimerRef.current) clearTimeout(typewriterTimerRef.current);
    };
  }, [typewriterRunning, messages]);

  const skipTypewriter = () => {
    setTypewriterRunning(false);
    const lastGuideMsg = [...messages].reverse().find(m => m.role === 'guide');
    if (lastGuideMsg) setDisplayedText(lastGuideMsg.text);
  };

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [messages, displayedText]);

  const lastGuideMsg = [...messages].reverse().find(m => m.role === 'guide');
  const isShowingTypewriter = lastGuideMsg && typewriterRunning;

  return (
    <div className="flex flex-col h-full bg-slate-950">
      {/* Messages */}
      <div ref={containerRef} className="flex-1 overflow-y-auto space-y-4 p-4">
        <AnimatePresence>
          {messages.map((msg, idx) => {
            const isLastGuide = msg === lastGuideMsg;
            const displayText = isLastGuide && isShowingTypewriter ? displayedText : msg.text;

            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <Card
                  className={`max-w-xs ${
                    msg.role === 'user'
                      ? 'bg-amber-600 border-amber-500 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-200'
                  } p-3 rounded-lg`}
                >
                  <p className="text-sm leading-relaxed break-words">{displayText}</p>

                  {/* Sparkline chips for mentioned cells */}
                  {msg.sparklines && Object.keys(msg.sparklines).length > 0 && (
                    <div className="mt-3 space-y-2">
                      {Object.entries(msg.sparklines).map(([cellId, data]) => {
                        const series = data.map(d => (typeof d.v === 'number' ? d.v : 0));
                        const meta = QUILT_CELLS.find(c => c.id === cellId);
                        return (
                          <div key={cellId} className="flex items-center gap-2 text-xs">
                            <span className="text-slate-300">{meta?.emoji} {cellId}</span>
                            <Sparkline
                              series={series}
                              width={80}
                              height={20}
                              color={msg.role === 'user' ? '#fef3c7' : '#f59e0b'}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Cached badge */}
                  {msg.cached && (
                    <Badge variant="outline" className="mt-2 text-xs">
                      ⚡ cached
                    </Badge>
                  )}

                  {/* Typewriter skip button */}
                  {isLastGuide && isShowingTypewriter && (
                    <button
                      onClick={skipTypewriter}
                      className="mt-2 text-xs text-slate-400 hover:text-slate-200 underline"
                    >
                      skip
                    </button>
                  )}
                </Card>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Loading indicator */}
        {isLoading && (
          <motion.div className="flex justify-start">
            <Card className="bg-slate-800 border-slate-700 p-3 rounded-lg">
              <div className="flex gap-1">
                <motion.div
                  className="w-2 h-2 rounded-full bg-slate-500"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1, repeat: Infinity }}
                />
                <motion.div
                  className="w-2 h-2 rounded-full bg-slate-500"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1, repeat: Infinity, delay: 0.2 }}
                />
                <motion.div
                  className="w-2 h-2 rounded-full bg-slate-500"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1, repeat: Infinity, delay: 0.4 }}
                />
              </div>
            </Card>
          </motion.div>
        )}
      </div>

      {/* Suggestions or input */}
      {messages.length === 0 ? (
        <div className="border-t border-slate-700 p-4 space-y-2">
          <p className="text-xs text-slate-400 mb-3">Try asking:</p>
          <div className="space-y-2">
            {SUGGESTIONS.map(suggestion => (
              <button
                key={suggestion}
                onClick={() => handleSendMessage(suggestion)}
                className="w-full text-left text-xs rounded px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="border-t border-slate-700 p-3 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage(input);
              }
            }}
            placeholder="Ask about the game…"
            className="flex-1 rounded bg-slate-800 border border-slate-600 px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500"
            disabled={isLoading}
          />
          <Button
            onClick={() => handleSendMessage(input)}
            disabled={isLoading || !input.trim()}
            className="bg-amber-600 hover:bg-amber-500 text-white"
            size="sm"
          >
            Send
          </Button>
        </div>
      )}
    </div>
  );
}
