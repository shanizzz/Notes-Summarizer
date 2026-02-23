import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  Upload,
  Sparkles,
  MessageCircle,
  Loader2,
  AlertCircle,
  Send,
  Copy,
  Check,
} from 'lucide-react';

const API = '/api';

function getErrorMessage(data, fallback) {
  const d = data?.detail;
  if (Array.isArray(d) && d[0]?.msg) return d[0].msg;
  if (typeof d === 'string') return d;
  return fallback;
}

export default function App() {
  const [mode, setMode] = useState('paste');
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [summaryResult, setSummaryResult] = useState(null);
  const [fullText, setFullText] = useState(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [askLoading, setAskLoading] = useState(false);
  const [copied, setCopied] = useState(null); // 'summary' | 'answer' | null
  const fileInputRef = useRef(null);

  const copyToClipboard = async (text, type) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError('Failed to copy');
    }
  };

  const handleSummarize = async () => {
    setError(null);
    setSummaryResult(null);
    setFullText(null);
    setAnswer(null);
    if (mode === 'paste' && !text.trim()) {
      setError('Enter some text to summarize.');
      return;
    }
    if (mode === 'file' && !file) {
      setError('Choose a PDF file.');
      return;
    }
    setLoading(true);
    try {
      const formData = new FormData();
      if (mode === 'paste') {
        formData.append('text', text.trim());
      } else {
        formData.append('file', file);
      }
      const res = await fetch(`${API}/summarize`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(getErrorMessage(data, 'Summarization failed'));
      setSummaryResult(data.summary_result);
      setFullText(data.full_text);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = async () => {
    if (!fullText || !question.trim()) return;
    setError(null);
    setAnswer(null);
    setAskLoading(true);
    try {
      const res = await fetch(`${API}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: fullText, question: question.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(getErrorMessage(data, 'Failed to get answer'));
      setAnswer(data.answer);
    } catch (err) {
      setError(err.message);
    } finally {
      setAskLoading(false);
    }
  };

  return (
    <div className="min-h-screen app-bg">
      <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8">
        <motion.header
          className="text-center mb-6"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <h1 className="font-serif text-3xl sm:text-4xl font-bold header-title">
            Notes Summarizer
          </h1>
          <p className="header-sub text-sm sm:text-base mt-1">
            Paste or upload → summarize → ask questions
          </p>
        </motion.header>

        {/* Row 1: Upload box | Summary (side by side) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 mb-4 sm:mb-6">
          <motion.section
            className="card-glass rounded-2xl p-4 sm:p-5 flex flex-col min-h-[260px]"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="flex gap-2 p-1 bg-black/40 rounded-lg w-fit mb-3">
                <button
                  type="button"
                  onClick={() => setMode('paste')}
                  className={`flex items-center gap-2 px-3 py-2 rounded-md font-medium text-sm transition-all ${
                    mode === 'paste'
                      ? 'bg-red-700 text-white shadow shadow-red-900/50'
                      : 'text-gray-400 hover:bg-gray-700 hover:text-gray-200'
                  }`}
                >
                  <FileText size={16} />
                  Paste
                </button>
                <button
                  type="button"
                  onClick={() => setMode('file')}
                  className={`flex items-center gap-2 px-3 py-2 rounded-md font-medium text-sm transition-all ${
                    mode === 'file'
                      ? 'bg-red-700 text-white shadow shadow-red-900/50'
                      : 'text-gray-400 hover:bg-gray-700 hover:text-gray-200'
                  }`}
                >
                  <Upload size={16} />
                  PDF
                </button>
              </div>

            <AnimatePresence mode="wait">
              {mode === 'paste' ? (
                <motion.div
                  key="paste"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 min-h-[120px] flex flex-col"
                >
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Paste notes or long text..."
                    className="w-full flex-1 min-h-[100px] max-h-[140px] px-3 py-2.5 rounded-xl border border-gray-600 bg-gray-800/80 text-gray-100 placeholder:text-gray-500 resize-none input-focus text-sm"
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="file"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 min-h-[120px] rounded-xl border-2 border-dashed border-red-800/60 bg-red-950/40 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-red-600 hover:bg-red-950/60 transition-colors"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
<Upload size={32} className="text-red-500" />
                    {file ? (
                      <p className="text-sm font-medium text-gray-300 truncate max-w-full px-2">
                        {file.name}
                      </p>
                    ) : (
                      <p className="text-sm text-gray-500">Click to upload PDF</p>
                    )}
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              onClick={handleSummarize}
              disabled={loading}
              className="mt-3 w-full py-3 px-4 btn-primary text-white font-semibold rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              whileHover={!loading ? { scale: 1.02 } : {}}
              whileTap={!loading ? { scale: 0.98 } : {}}
            >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Summarizing...
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    Summarize
                  </>
                )}
            </motion.button>
          </motion.section>

          <motion.section
            className="card-glass rounded-2xl p-4 sm:p-5 flex flex-col min-h-[260px]"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: 0.05 }}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-200">
                <Sparkles size={18} className="text-red-500" />
                Summary
              </h2>
              {summaryResult && (
                <motion.button
                  type="button"
                  onClick={() => copyToClipboard(summaryResult, 'summary')}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-400 hover:bg-gray-700 hover:text-gray-200 transition-colors"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  {copied === 'summary' ? (
                    <>
                      <Check size={14} />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      Copy
                    </>
                  )}
                </motion.button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto min-h-0 rounded-lg bg-black/30 border border-gray-700/50 p-3">
              {summaryResult ? (
                <pre className="whitespace-pre-wrap font-sans text-gray-300 text-sm leading-relaxed">
                  {summaryResult}
                </pre>
              ) : (
                <p className="text-sm text-gray-500">Summary will appear here after you paste or upload and click Summarize.</p>
              )}
            </div>
          </motion.section>
        </div>

        {/* Row 2: Q&A horizontal - question (left) | answer (right) */}
        <motion.section
          className="card-glass rounded-2xl p-4 sm:p-5"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-200 mb-3">
            <MessageCircle size={18} className="text-red-500" />
            Ask a question
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <p className="text-xs text-gray-500">
                {fullText ? 'Questions use your summarized document.' : 'Summarize a document first.'}
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAsk()}
                  placeholder="e.g. What is the main idea?"
                  disabled={!fullText}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-gray-600 bg-gray-800/80 text-gray-100 placeholder:text-gray-500 text-sm input-focus disabled:opacity-60 disabled:cursor-not-allowed"
                />
                <motion.button
                  type="button"
                  onClick={handleAsk}
                  disabled={askLoading || !fullText}
                  className="p-2.5 rounded-xl btn-send text-white disabled:opacity-50 transition-all shrink-0"
                  whileHover={!askLoading && fullText ? { scale: 1.05 } : {}}
                  whileTap={!askLoading && fullText ? { scale: 0.95 } : {}}
                >
                  {askLoading ? (
                    <Loader2 size={20} className="animate-spin" />
                  ) : (
                    <Send size={20} />
                  )}
                </motion.button>
              </div>
            </div>
            <div className="rounded-lg bg-black/30 border border-gray-700/50 p-3 min-h-[80px]">
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="text-xs font-semibold text-red-400 uppercase tracking-wide">Answer</span>
                {answer && (
                  <motion.button
                    type="button"
                    onClick={() => copyToClipboard(answer, 'answer')}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-gray-400 hover:bg-gray-700 hover:text-gray-200 transition-colors"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    {copied === 'answer' ? (
                      <>
                        <Check size={14} />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy size={14} />
                        Copy
                      </>
                    )}
                  </motion.button>
                )}
              </div>
              <AnimatePresence mode="wait">
                {answer ? (
                  <motion.p
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mt-1 text-sm text-gray-300 leading-relaxed"
                  >
                    {answer}
                  </motion.p>
                ) : (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="mt-1 text-sm text-gray-500"
                  >
                    Your answer will appear here.
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.section>

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="fixed bottom-4 left-1/2 -translate-x-1/2 max-w-md p-4 rounded-xl bg-red-800 text-white flex items-center gap-3 text-sm shadow-xl border border-red-600/50 z-50"
            >
              <AlertCircle size={20} className="shrink-0" />
              {error}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
