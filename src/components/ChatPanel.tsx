import React, { useState, useRef, useEffect } from 'react';
import type { ChatMessagePayload } from '../game/types';
import { Send, X, Smile, Mic, MicOff } from 'lucide-react';

interface ChatPanelProps {
  messages: ChatMessagePayload[];
  currentDistrict: string;
  dmTarget: { uid: string; username: string } | null;
  mutedUids: string[];
  blockedUids: string[];
  chatError: string | null;
  autoFocusTick?: number;
  voiceActive?: boolean;
  voiceError?: string | null;
  nearbyVoiceCount?: number;
  onToggleVoice?: () => void;
  onSendMessage: (channel: 'nearby' | 'district' | 'world' | 'party' | 'dm', text: string, recipientUid?: string) => void;
  onClose: () => void;
}

const QUICK_MESSAGES = ['Namaskaram!', 'Want to grab Chaya?', 'Let us race boats!', 'Nice outfit!', 'Meet at Ernakulam!'];
const EMOJIS = ['👋', '☕', '🌴', '🚤', '🎉', '😄', '❤️'];

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  currentDistrict,
  dmTarget,
  mutedUids,
  blockedUids,
  chatError,
  autoFocusTick,
  voiceActive = false,
  voiceError,
  nearbyVoiceCount = 0,
  onToggleVoice,
  onSendMessage,
  onClose,
}) => {
  const [channel, setChannel] = useState<'nearby' | 'district' | 'world' | 'party' | 'dm'>(dmTarget ? 'dm' : 'nearby');
  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [autoFocusTick]);

  useEffect(() => {
    if (dmTarget) setChannel('dm');
  }, [dmTarget]);

  const visibleMessages = messages.filter((m) => {
    if (mutedUids.includes(m.senderUid) || blockedUids.includes(m.senderUid)) return false;
    if (channel === 'dm' && dmTarget) {
      return m.channel === 'dm' && (m.senderUid === dmTarget.uid || m.recipientUid === dmTarget.uid);
    }
    return m.channel === channel;
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSendMessage(channel, text.trim(), dmTarget?.uid);
    setText('');
  };

  return (
    <div className="fixed bottom-24 left-4 z-30 w-[calc(100vw-2rem)] max-w-md bg-white/95 border border-stone-300 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[55vh]">
      <div className="px-4 py-2.5 bg-stone-100 border-b border-stone-200 flex items-center justify-between">
        <div className="flex gap-1 overflow-x-auto">
          {(['nearby', 'district', 'world', 'party', ...(dmTarget ? ['dm' as const] : [])] as const).map((c) => (
            <button
              key={c}
              onClick={() => setChannel(c)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded capitalize whitespace-nowrap ${
                channel === c ? 'bg-emerald-800 text-white' : 'text-stone-600 hover:bg-stone-200'
              }`}
            >
              {c === 'dm' && dmTarget ? `DM: ${dmTarget.username}` : c === 'district' ? currentDistrict : c}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onToggleVoice && (
            <button
              type="button"
              onClick={onToggleVoice}
              title={voiceActive ? 'Turn off nearby voice chat' : 'Enable nearby voice chat'}
              className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                voiceActive
                  ? 'bg-emerald-700 text-white'
                  : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
              }`}
            >
              {voiceActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>{voiceActive ? `Mic (${nearbyVoiceCount})` : 'Mic Off'}</span>
            </button>
          )}
          <button onClick={onClose} className="p-1 rounded hover:bg-stone-200" aria-label="Close chat">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scroll p-3 space-y-2 min-h-[180px]">
        {visibleMessages.length === 0 ? (
          <p className="text-xs text-stone-500 text-center py-8">No messages in this channel yet. Say Namaskaram!</p>
        ) : (
          visibleMessages.map((m) => (
            <div key={m.id} className="text-xs leading-relaxed">
              <span className="font-bold text-emerald-900">{m.senderName}: </span>
              <span className="text-stone-800 break-words">{m.text}</span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {chatError && <div className="px-3 py-1.5 text-[11px] bg-red-50 text-red-700 border-t border-red-200">{chatError}</div>}
      {voiceError && <div className="px-3 py-1.5 text-[11px] bg-amber-50 text-amber-800 border-t border-amber-200">{voiceError}</div>}

      <div className="px-3 py-1.5 border-t border-stone-200 flex gap-1.5 overflow-x-auto bg-stone-50">
        {QUICK_MESSAGES.map((qm) => (
          <button
            key={qm}
            type="button"
            onClick={() => onSendMessage(channel, qm, dmTarget?.uid)}
            className="px-2 py-0.5 text-[11px] bg-white border border-stone-200 rounded hover:bg-emerald-50 whitespace-nowrap shrink-0"
          >
            {qm}
          </button>
        ))}
      </div>

      {showEmoji && (
        <div className="px-3 py-1.5 border-t border-stone-200 flex gap-2 bg-white">
          {EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => setText((prev) => prev + em)}
              className="text-base hover:scale-125 transition-transform"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="p-2.5 border-t border-stone-200 flex items-center gap-2 bg-white">
        <button
          type="button"
          onClick={() => setShowEmoji((s) => !s)}
          className="p-2 text-stone-500 hover:text-stone-900 rounded-lg"
          aria-label="Emoji"
        >
          <Smile className="w-4 h-4" />
        </button>
        <input
          ref={inputRef}
          type="text"
          maxLength={240}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message players (no phone/email PII)..."
          className="flex-1 text-xs px-3 py-2 border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
        />
        <button
          type="submit"
          className="p-2 bg-emerald-800 text-white rounded-lg hover:bg-emerald-900"
          aria-label="Send"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
