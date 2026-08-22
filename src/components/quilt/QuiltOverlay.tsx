'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { useQuiltFeed } from './quiltClient';
import SheetTab from './SheetTab';
import DawTab from './DawTab';
import ChatTab from './ChatTab';

type TabId = 'sheet' | 'daw' | 'chat';

interface QuiltOverlayProps {
  open: boolean;
  onClose: () => void;
  onPauseGame: (paused: boolean) => void;
}

export default function QuiltOverlay({
  open,
  onClose,
  onPauseGame,
}: QuiltOverlayProps) {
  const feed = useQuiltFeed();
  const [activeTab, setActiveTab] = useState<TabId>('sheet');
  const [showFloatingChat, setShowFloatingChat] = useState(false);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const tabs: Array<{ id: TabId; label: string; emoji: string }> = [
    { id: 'sheet', label: 'SHEET', emoji: '📋' },
    { id: 'daw', label: 'DAW', emoji: '🎹' },
    { id: 'chat', label: 'CHAT', emoji: '💬' },
  ];

  if (!open) return null;

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[99] bg-black/40 backdrop-blur-sm"
          />

          {/* Overlay container */}
          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed inset-0 z-[100] flex flex-col bg-slate-950 rounded-t-3xl"
            style={{ maxHeight: '90vh' }}
          >
            {/* Top bar */}
            <div className="flex items-center justify-between border-b border-slate-700 px-6 py-4 flex-shrink-0">
              <div className="flex flex-col gap-1">
                <h2 className="text-xl font-bold text-slate-100">🪡 QUILT VIEW</h2>
                <p className="text-xs text-slate-400 italic">
                  the game IS the lesson — watch the cells talk
                </p>
              </div>
              <button
                onClick={onClose}
                className="rounded-full p-2 hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 border-b border-slate-700 px-6 py-2 flex-shrink-0">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
                    activeTab === tab.id
                      ? 'text-amber-300 bg-slate-800/50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{tab.emoji} {tab.label}</span>
                  {activeTab === tab.id && (
                    <motion.div
                      layoutId="tabIndicator"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-400"
                      transition={{ type: 'spring', damping: 20, stiffness: 200 }}
                    />
                  )}
                </button>
              ))}
              <div className="flex-1" />
              {(activeTab === 'sheet' || activeTab === 'daw') && (
                <motion.button
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  onClick={() => setActiveTab('chat')}
                  className="text-sm text-slate-400 hover:text-slate-200 rounded px-3 py-1 bg-slate-800/50 transition-colors"
                >
                  💬 Chat
                </motion.button>
              )}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-hidden">
              <AnimatePresence mode="wait">
                {activeTab === 'sheet' && (
                  <motion.div
                    key="sheet"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="h-full"
                  >
                    <SheetTab feed={feed} />
                  </motion.div>
                )}

                {activeTab === 'daw' && (
                  <motion.div
                    key="daw"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="h-full"
                  >
                    <DawTab feed={feed} onPauseGame={onPauseGame} />
                  </motion.div>
                )}

                {activeTab === 'chat' && (
                  <motion.div
                    key="chat"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="h-full"
                  >
                    <ChatTab feed={feed} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          {/* Floating chat button (visible on SHEET/DAW) */}
          {(activeTab === 'sheet' || activeTab === 'daw') && (
            <motion.button
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              onClick={() => setActiveTab('chat')}
              className="fixed bottom-6 right-6 z-[100] w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-600 text-white shadow-lg flex items-center justify-center text-2xl transition-colors"
            >
              💬
            </motion.button>
          )}
        </>
      )}
    </AnimatePresence>
  );
}
