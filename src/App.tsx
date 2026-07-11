/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Volume2, 
  VolumeX, 
  Copy, 
  Check, 
  Trash2, 
  History, 
  CornerDownLeft, 
  X,
  Percent
} from 'lucide-react';
import { playClickSound } from './utils/audio';

interface HistoryItem {
  id: string;
  formula: string;
  result: string;
  timestamp: number;
}

export default function App() {
  // Calculator core states
  const [currentInput, setCurrentInput] = useState<string>('0');
  const [previousValue, setPreviousValue] = useState<string | null>(null);
  const [operator, setOperator] = useState<string | null>(null);
  const [formula, setFormula] = useState<string>('');
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [isReadyToOverwrite, setIsReadyToOverwrite] = useState<boolean>(false);

  // User preference & utility states
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('calc_sound');
    return saved !== null ? saved === 'true' : true;
  });
  const [copied, setCopied] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  
  // Local storage persistence for history
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    const saved = localStorage.getItem('calc_history');
    return saved ? JSON.parse(saved) : [];
  });

  // Persist settings
  useEffect(() => {
    localStorage.setItem('calc_history', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    localStorage.setItem('calc_sound', soundEnabled.toString());
  }, [soundEnabled]);

  // Floating-point accurate evaluator helper
  const evaluate = (val1: string, op: string, val2: string): string => {
    const n1 = parseFloat(val1);
    const n2 = parseFloat(val2);
    if (isNaN(n1) || isNaN(n2)) return 'Error';
    
    let res = 0;
    switch (op) {
      case '+':
        res = n1 + n2;
        break;
      case '-':
        res = n1 - n2;
        break;
      case '×':
        res = n1 * n2;
        break;
      case '÷':
        if (n2 === 0) return 'Error';
        res = n1 / n2;
        break;
      default:
        return '0';
    }
    
    // Mitigate IEEE 754 float precision anomalies e.g., 0.1 + 0.2
    return Number(res.toFixed(10)).toString();
  };

  // Central button press handler
  const handleButtonPress = useCallback((val: string) => {
    // 1. Audio feedback
    let soundType: 'number' | 'operator' | 'action' = 'number';
    if (['+', '-', '×', '÷'].includes(val)) soundType = 'operator';
    else if (['C', 'DEL', '=', '±', '%'].includes(val)) soundType = 'action';
    
    if (soundEnabled) {
      playClickSound(soundType);
    }

    // 2. State Machine
    if (/\d/.test(val)) {
      // Number Typed
      setCurrentInput(prev => {
        if (isFinished || isReadyToOverwrite) {
          setIsFinished(false);
          setIsReadyToOverwrite(false);
          return val;
        }
        if (prev === '0' || prev === 'Error') {
          return val;
        }
        if (prev.length >= 15) return prev; // Avoid display overflow
        return prev + val;
      });
    } else if (val === '.') {
      // Decimal typed
      setCurrentInput(prev => {
        if (isFinished || isReadyToOverwrite) {
          setIsFinished(false);
          setIsReadyToOverwrite(false);
          return '0.';
        }
        if (prev === 'Error') return '0.';
        if (prev.includes('.')) return prev;
        return prev + '.';
      });
    } else if (val === 'C') {
      // Reset State
      setCurrentInput('0');
      setPreviousValue(null);
      setOperator(null);
      setFormula('');
      setIsFinished(false);
      setIsReadyToOverwrite(false);
    } else if (val === 'DEL') {
      // Backspace character
      if (isFinished) {
        setFormula('');
        setIsFinished(false);
        return;
      }
      setCurrentInput(prev => {
        if (prev === 'Error' || prev.length <= 1) return '0';
        return prev.slice(0, -1);
      });
    } else if (val === '±') {
      // Negate current value
      setCurrentInput(prev => {
        if (prev === '0' || prev === 'Error') return prev;
        if (prev.startsWith('-')) return prev.slice(1);
        return '-' + prev;
      });
    } else if (val === '%') {
      // Percentage conversion
      setCurrentInput(prev => {
        if (prev === 'Error') return prev;
        const num = parseFloat(prev);
        if (isNaN(num)) return '0';
        return Number((num / 100).toFixed(10)).toString();
      });
    } else if (['+', '-', '×', '÷'].includes(val)) {
      // Operator selected
      setPreviousValue(prevVal => {
        const currentValToUse = currentInput === 'Error' ? '0' : currentInput;
        
        if (prevVal === null) {
          // Setting up first operator
          setOperator(val);
          setFormula(`${currentValToUse} ${val}`);
          setIsReadyToOverwrite(true);
          return currentValToUse;
        } else {
          if (isReadyToOverwrite && operator !== null) {
            // Operator overridden
            setOperator(val);
            setFormula(`${prevVal} ${val}`);
            return prevVal;
          } else if (operator !== null) {
            // Perform intermediate evaluation
            const res = evaluate(prevVal, operator, currentValToUse);
            if (res === 'Error') {
              setCurrentInput('Error');
              setFormula('');
              setIsReadyToOverwrite(false);
              setOperator(null);
              return null;
            }
            setOperator(val);
            setFormula(`${res} ${val}`);
            setCurrentInput(res);
            setIsReadyToOverwrite(true);
            return res;
          }
          return prevVal;
        }
      });
    } else if (val === '=') {
      // Final calculation evaluation
      if (previousValue !== null && operator !== null) {
        const currentValToUse = currentInput === 'Error' ? '0' : currentInput;
        const resultVal = evaluate(previousValue, operator, currentValToUse);
        
        if (resultVal !== 'Error') {
          const finishedFormula = `${previousValue} ${operator} ${currentValToUse}`;
          setFormula(`${finishedFormula} =`);
          
          // Append history item
          const newItem: HistoryItem = {
            id: Date.now().toString(),
            formula: finishedFormula,
            result: resultVal,
            timestamp: Date.now()
          };
          setHistory(prev => [newItem, ...prev]);
          
          setCurrentInput(resultVal);
          setPreviousValue(null);
          setOperator(null);
          setIsFinished(true);
          setIsReadyToOverwrite(true);
        } else {
          setCurrentInput('Error');
          setPreviousValue(null);
          setOperator(null);
          setFormula('');
          setIsFinished(true);
          setIsReadyToOverwrite(true);
        }
      }
    }
  }, [currentInput, previousValue, operator, isFinished, isReadyToOverwrite, soundEnabled]);

  // Copy result to clipboard
  const copyResult = () => {
    if (currentInput === 'Error') return;
    navigator.clipboard.writeText(currentInput);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Restore history formula/result
  const restoreHistory = (item: HistoryItem) => {
    setCurrentInput(item.result);
    setFormula(item.formula + ' =');
    setPreviousValue(null);
    setOperator(null);
    setIsFinished(true);
    setIsReadyToOverwrite(true);
  };

  // Physical keyboard listeners integration
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent browser scroll or search overrides for calculation-relevant hotkeys
      if (['/', '*', '+', '-', 'Enter', ' ', 'Backspace', 'Escape'].includes(e.key)) {
        e.preventDefault();
      }

      let keyChar = e.key;
      if (keyChar === 'Enter') keyChar = '=';
      if (keyChar === 'Escape') keyChar = 'C';
      if (keyChar === '*') keyChar = '×';
      if (keyChar === '/') keyChar = '÷';
      if (keyChar === 'Backspace') keyChar = 'DEL';
      if (keyChar === '%') keyChar = '%';

      const validKeys = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '-', '×', '÷', '=', 'C', 'DEL', '%'];
      if (validKeys.includes(keyChar)) {
        setActiveKey(keyChar);
        handleButtonPress(keyChar);
      }
    };

    const handleKeyUp = () => {
      setActiveKey(null);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleButtonPress]);

  // Responsive dynamic scaling calculation display to match extra-light display style
  const getDisplayFontSizeClass = (text: string) => {
    if (text.length > 12) return 'text-4xl xs:text-5xl';
    if (text.length > 8) return 'text-5xl xs:text-6xl';
    return 'text-6xl xs:text-7xl';
  };

  return (
    <div id="calculator-app" className="min-h-screen bg-[#050505] flex flex-col justify-between p-4 sm:p-8 text-white overflow-x-hidden relative select-none">
      
      {/* Absolute Ambient Sophisticated Glow Blobs */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] bg-amber-900/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-[400px] h-[400px] bg-zinc-800/15 rounded-full blur-[120px] pointer-events-none" />

      {/* Main Workspace Layout */}
      <main className="flex-1 flex flex-col items-center justify-center py-8 z-10">
        
        {/* Brand Header */}
        <div className="mb-8 text-center relative z-10 max-w-md w-full">
          <div className="flex items-center justify-center gap-3 mb-3">
            <span className="px-2 py-0.5 rounded border border-zinc-800 text-[9px] uppercase tracking-[0.25em] text-zinc-500 font-bold">Public Release</span>
            <span className="w-1 h-1 rounded-full bg-zinc-800" />
            <span className="text-[9px] text-zinc-400 uppercase tracking-widest font-semibold">github.com/ppw1432/nexus-calc</span>
          </div>
          <h1 className="text-4xl font-extralight tracking-tight text-zinc-100">
            Nexus <span style={{ fontFamily: "'Georgia', serif" }} className="italic text-amber-500">Dark</span>
          </h1>
        </div>

        {/* Outer Layout container for Calculator + History panel */}
        <div className="flex flex-col md:flex-row gap-6 items-center md:items-stretch justify-center max-w-4xl w-full">
          
          {/* Main Monolith Calculator Faceplate */}
          <div className="w-full max-w-[360px] bg-[#121212]/80 backdrop-blur-xl border border-zinc-800/50 rounded-[56px] p-8 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.7)] flex flex-col justify-between relative overflow-hidden">
            
            {/* Top Sleek Industrial Controls strip */}
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-zinc-800/40">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] text-zinc-500 tracking-wider font-mono">SYSTEM READY</span>
              </div>
              
              <div className="flex items-center gap-1.5">
                {/* Audio volume switch */}
                <button
                  id="sound-toggle-btn"
                  onClick={() => setSoundEnabled(prev => !prev)}
                  className={`p-1.5 rounded-full border transition-all duration-150 ${soundEnabled ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-transparent text-zinc-600 border-transparent hover:text-zinc-400'}`}
                  title={soundEnabled ? '소리 피드백 끄기' : '소리 피드백 켜기'}
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>

                {/* History drawer toggle */}
                <button
                  id="history-toggle-btn"
                  onClick={() => setShowHistory(prev => !prev)}
                  className={`p-1.5 rounded-full border transition-all duration-150 ${showHistory ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' : 'bg-transparent text-zinc-600 border-transparent hover:text-zinc-400'}`}
                  title="계산기 기록 토글"
                >
                  <History className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Display screen */}
            <div className="flex flex-col items-end justify-end h-32 mb-6 px-3 relative overflow-hidden rounded-2xl group">
              
              {/* Formula representation string */}
              <div className="text-zinc-500 text-sm tracking-tighter mb-1 font-mono opacity-80 select-all max-w-full truncate text-right">
                {formula || '\u00A0'}
              </div>

              {/* Dynamic current value & clipboard indicator */}
              <div className="flex items-baseline justify-end w-full gap-2 group/val">
                
                {/* Floating clipboard button */}
                <button
                  id="copy-to-clipboard-btn"
                  onClick={copyResult}
                  disabled={currentInput === 'Error'}
                  className={`absolute left-2 bottom-2 p-1.5 rounded-lg transition-all opacity-0 group-hover:opacity-100 ${copied ? 'bg-emerald-500/10 text-emerald-400' : 'text-zinc-600 hover:text-zinc-400 hover:bg-zinc-900'} disabled:opacity-0`}
                  title="결과 복사"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>

                <div 
                  className={`font-extralight tracking-tighter text-white display-glow break-all transition-all leading-tight text-right w-full ${getDisplayFontSizeClass(currentInput)}`}
                >
                  {currentInput}
                </div>
              </div>

              {/* Toast clipboard notification bubble */}
              <AnimatePresence>
                {copied && (
                  <motion.div 
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className="absolute top-0 left-2 bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10px] px-2 py-0.5 rounded shadow-lg backdrop-blur-md"
                  >
                    복사 완료
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* High-fidelity Circular Buttons Grid layout */}
            <div className="grid grid-cols-4 gap-4">
              
              {/* Row 1 */}
              <button
                id="btn-clear"
                onClick={() => handleButtonPress('C')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-base font-light ${
                  activeKey === 'C' 
                    ? 'bg-rose-500 text-slate-950 scale-95 shadow-lg shadow-rose-500/20' 
                    : 'bg-[#2c2c2e] hover:bg-[#3c3c3e] active:bg-[#48484a] text-[#d1d1d6]'
                }`}
              >
                C
              </button>
              <button
                id="btn-plusminus"
                onClick={() => handleButtonPress('±')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-lg font-light ${
                  activeKey === '±' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#2c2c2e] hover:bg-[#3c3c3e] active:bg-[#48484a] text-[#d1d1d6]'
                }`}
              >
                ±
              </button>
              <button
                id="btn-percent"
                onClick={() => handleButtonPress('%')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none font-light ${
                  activeKey === '%' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#2c2c2e] hover:bg-[#3c3c3e] active:bg-[#48484a] text-[#d1d1d6]'
                }`}
              >
                <Percent className="w-4 h-4" />
              </button>
              <button
                id="btn-divide"
                onClick={() => handleButtonPress('÷')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-2xl font-light ${
                  operator === '÷' || activeKey === '÷'
                    ? 'bg-amber-500 text-slate-950 scale-95 shadow-lg shadow-amber-500/30' 
                    : 'bg-[#d97706] hover:bg-amber-500 active:bg-[#d97706]/90 text-white'
                }`}
              >
                ÷
              </button>

              {/* Row 2 */}
              <button
                id="btn-7"
                onClick={() => handleButtonPress('7')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '7' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                7
              </button>
              <button
                id="btn-8"
                onClick={() => handleButtonPress('8')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '8' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                8
              </button>
              <button
                id="btn-9"
                onClick={() => handleButtonPress('9')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '9' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                9
              </button>
              <button
                id="btn-multiply"
                onClick={() => handleButtonPress('×')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-2xl font-light ${
                  operator === '×' || activeKey === '×'
                    ? 'bg-amber-500 text-slate-950 scale-95 shadow-lg shadow-amber-500/30' 
                    : 'bg-[#d97706] hover:bg-amber-500 active:bg-[#d97706]/90 text-white'
                }`}
              >
                ×
              </button>

              {/* Row 3 */}
              <button
                id="btn-4"
                onClick={() => handleButtonPress('4')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '4' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                4
              </button>
              <button
                id="btn-5"
                onClick={() => handleButtonPress('5')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '5' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                5
              </button>
              <button
                id="btn-6"
                onClick={() => handleButtonPress('6')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '6' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                6
              </button>
              <button
                id="btn-subtract"
                onClick={() => handleButtonPress('-')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-2xl font-light ${
                  operator === '-' || activeKey === '-'
                    ? 'bg-amber-500 text-slate-950 scale-95 shadow-lg shadow-amber-500/30' 
                    : 'bg-[#d97706] hover:bg-amber-500 active:bg-[#d97706]/90 text-white'
                }`}
              >
                −
              </button>

              {/* Row 4 */}
              <button
                id="btn-1"
                onClick={() => handleButtonPress('1')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '1' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                1
              </button>
              <button
                id="btn-2"
                onClick={() => handleButtonPress('2')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '2' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                2
              </button>
              <button
                id="btn-3"
                onClick={() => handleButtonPress('3')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '3' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                3
              </button>
              <button
                id="btn-add"
                onClick={() => handleButtonPress('+')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-2xl font-light ${
                  operator === '+' || activeKey === '+'
                    ? 'bg-amber-500 text-slate-950 scale-95 shadow-lg shadow-amber-500/30' 
                    : 'bg-[#d97706] hover:bg-amber-500 active:bg-[#d97706]/90 text-white'
                }`}
              >
                +
              </button>

              {/* Row 5 - Double Column 0 */}
              <button
                id="btn-0"
                onClick={() => handleButtonPress('0')}
                style={{ gridColumn: 'span 2' }}
                className={`h-full rounded-full flex items-center justify-start px-8 transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '0' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                0
              </button>
              <button
                id="btn-dot"
                onClick={() => handleButtonPress('.')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-xl font-light ${
                  activeKey === '.' 
                    ? 'bg-zinc-600 text-white' 
                    : 'bg-[#1c1c1e] hover:bg-[#2c2c2e] active:bg-[#3a3a3c] text-white'
                }`}
              >
                .
              </button>
              <button
                id="btn-equals"
                onClick={() => handleButtonPress('=')}
                className={`w-full aspect-square rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 select-none text-2xl font-light bg-[#d97706] hover:bg-amber-500 active:bg-amber-400 text-white`}
              >
                =
              </button>
            </div>

            {/* Quick Keyboard Instruction Row (Sleek matching theme style) */}
            <div className="mt-6 pt-4 border-t border-zinc-800/40 flex items-center justify-center gap-1.5 text-[10px] text-zinc-600">
              <span className="uppercase tracking-[0.1em] font-mono">Keyboard Integration Active</span>
            </div>
          </div>

          {/* Collapsible/Slide-out History Workspace (Styled with Sophisticated dark matching design) */}
          <AnimatePresence>
            {showHistory && (
              <motion.div
                initial={{ opacity: 0, x: 20, width: 0 }}
                animate={{ opacity: 1, x: 0, width: 'auto' }}
                exit={{ opacity: 0, x: 20, width: 0 }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="w-full max-w-[360px] md:w-80 flex flex-col z-10"
              >
                <div className="bg-[#121212]/80 backdrop-blur-xl border border-zinc-800/50 rounded-[56px] p-6 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.7)] h-full flex flex-col justify-between min-h-[400px] md:min-h-0 relative overflow-hidden">
                  
                  {/* Top Header */}
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-zinc-800/40 mb-4">
                      <div className="flex items-center gap-2 text-amber-500">
                        <History className="w-4 h-4" />
                        <h2 className="font-sans font-semibold tracking-wide text-xs uppercase">계산 히스토리</h2>
                      </div>
                      <div className="flex items-center gap-2">
                        {history.length > 0 && (
                          <button
                            id="clear-history-btn"
                            onClick={() => setHistory([])}
                            className="text-zinc-600 hover:text-rose-400 p-1 rounded transition-colors duration-150"
                            title="기록 지우기"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          id="close-history-btn"
                          onClick={() => setShowHistory(false)}
                          className="text-zinc-600 hover:text-zinc-400 p-1 rounded md:hidden"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Scrollable list */}
                    <div className="overflow-y-auto max-h-[300px] md:max-h-[320px] pr-1 space-y-3">
                      {history.length === 0 ? (
                        <div className="text-center py-12 text-zinc-600 text-xs font-light flex flex-col items-center gap-2">
                          <History className="w-8 h-8 text-zinc-800 stroke-1" />
                          <span>기록된 계산 결과가 없습니다.</span>
                        </div>
                      ) : (
                        history.map((item) => (
                          <motion.button
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            key={item.id}
                            onClick={() => restoreHistory(item)}
                            className="w-full text-left p-3 rounded-2xl bg-zinc-950/30 border border-zinc-900/20 hover:border-amber-500/30 hover:bg-zinc-950/50 transition-all duration-150 group flex flex-col gap-1 cursor-pointer"
                          >
                            <div className="text-[11px] text-zinc-500 font-mono truncate w-full group-hover:text-zinc-400">
                              {item.formula}
                            </div>
                            <div className="text-sm font-mono font-semibold text-zinc-300 group-hover:text-amber-500 truncate w-full flex justify-between items-center">
                              <span>= {item.result}</span>
                              <CornerDownLeft className="w-3.5 h-3.5 text-zinc-800 group-hover:text-amber-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                          </motion.button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Info bottom text */}
                  {history.length > 0 && (
                    <div className="text-[9px] text-zinc-600 mt-4 pt-3 border-t border-zinc-800/40 text-center uppercase tracking-wider font-light">
                      기록을 클릭하면 복구됩니다
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

        </div>

        {/* Sophisticated Hardware Info Bottom Deck */}
        <div className="mt-14 flex items-center gap-10 text-zinc-600 relative z-10">
          <div className="flex flex-col items-center">
            <span className="text-[9px] uppercase tracking-[0.2em] font-bold mb-1 opacity-50">Stability</span>
            <span className="text-[11px] text-zinc-400 font-medium">Stable-v1.0.4</span>
          </div>
          <div className="w-px h-6 bg-zinc-800/60" />
          <div className="flex flex-col items-center">
            <span className="text-[9px] uppercase tracking-[0.2em] font-bold mb-1 opacity-50">Precision</span>
            <span className="text-[11px] text-zinc-400 font-medium">Float64 Bit</span>
          </div>
          <div className="w-px h-6 bg-zinc-800/60" />
          <div className="flex flex-col items-center">
            <span className="text-[9px] uppercase tracking-[0.2em] font-bold mb-1 opacity-50">License</span>
            <span className="text-[11px] text-zinc-400 font-medium">MIT / OSS</span>
          </div>
        </div>

      </main>

      {/* Footer Section */}
      <footer className="max-w-4xl mx-auto w-full z-10 py-4 flex flex-col sm:flex-row justify-between items-center gap-2 border-t border-zinc-900/40 mt-4 text-zinc-600">
        <span className="text-[11px] font-light tracking-wide">
          &copy; {new Date().getFullYear()} Monolith Nexus. Built for full offline portability.
        </span>
        <div className="flex gap-4">
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors duration-150"
          >
            GitHub 공유용 리포지토리 생성 가능
          </a>
        </div>
      </footer>

    </div>
  );
}
