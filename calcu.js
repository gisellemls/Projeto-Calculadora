/* calcu.js — versão profissional para as classes existentes no HTML
   Suporta: números, ., + - * /, =, %, AC, backspace (X), ±, teclado
   Assumimos que o HTML tem:
   - um container principal com classe .Calculadora
   - um elemento .screen (onde exibiremos previous / current)
   - um container .key contendo botões com classes .number, .op, .func, .zero
*/

(() => {
  'use strict';

  /* ---------- Utilitários ---------- */
  const toNumber = str => {
    if (str === '' || str == null) return 0;
    // remove espaços / vírgulas
    return Number(String(str).replace(/[^\d.-]/g, '')) || 0;
  };

  const roundSafe = (n, decimals = 12) => {
    // evita flutuação IEEE: limita casas decimais e remove zeros finais
    const factor = Math.pow(10, decimals);
    const v = Math.round((n + Number.EPSILON) * factor) / factor;
    // remove trailing zeros
    return parseFloat(v.toString());
  };

  const normalizeOp = op => {
    if (!op) return null;
    const map = { '×': '*', 'x': '*', 'X': '*', '÷': '/', '–': '-', '−': '-', '×': '*' };
    return map[op] || op;
  };

  /* Formata para exibição (não quebra calculo interno) */
  const formatForDisplay = value => {
    if (value === '' || value == null) return '0';
    const num = Number(value);
    if (!isFinite(num)) return 'Erro';
    // separador de milhar opcional: aqui uso simples para manter polish
    const [intPart, decPart] = String(num).split('.');
    const intFmt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return decPart ? `${intFmt},${decPart}` : intFmt;
  };

  /* ---------- DOM ---------- */
  const app = document.querySelector('.Calculadora');
  if (!app) {
    console.warn('calcu.js: container .Calculadora não encontrado.');
    return;
  }

  const screen = app.querySelector('.screen') || (() => {
    // se não existir, criar uma screen simples
    const s = document.createElement('div');
    s.className = 'screen';
    app.prepend(s);
    return s;
  })();

  // cria display interno (previous / current) se necessário
  let prevEl = screen.querySelector('.prev');
  let currEl = screen.querySelector('.current');
  if (!prevEl || !currEl) {
    screen.innerHTML = `
      <div class="prev" aria-hidden="true"></div>
      <div class="current" aria-live="polite">0</div>
    `;
    prevEl = screen.querySelector('.prev');
    currEl = screen.querySelector('.current');
  }

  const keysContainer = app.querySelector('.key') || app; // se não tiver, escuta no app

  /* ---------- Estado ---------- */
  let current = '0';      // string exibida e usada para cálculos
  let previous = '';      // valor anterior (string)
  let operator = null;    // '+' '-' '*' '/'
  let waitingForNew = false; // se o próximo número deve substituir o current

  /* ---------- Funções ---------- */
  function updateDisplay() {
    currEl.textContent = formatForDisplay(current);
    prevEl.textContent = previous ? `${formatForDisplay(previous)} ${operator || ''}` : '';
  }

  function inputDigit(d) {
    if (waitingForNew) {
      current = d === '.' ? '0.' : d;
      waitingForNew = false;
      return;
    }
    if (d === '.' && current.includes('.')) return; // evita duplicar ponto
    if (current === '0' && d !== '.') current = d;
    else current = current + d;
  }

  function setOperator(opRaw) {
    const op = normalizeOp(opRaw);
    if (!op) return;
    // quando já existe operator e não estamos esperando novo número => calcular primeiro
    if (operator && !waitingForNew) {
      compute();
    }
    operator = op;
    previous = current;
    waitingForNew = true;
  }

  function compute() {
    if (!operator || previous === '') return;
    const a = toNumber(previous);
    const b = toNumber(current);
    let res;
    switch (operator) {
      case '+': res = a + b; break;
      case '-': res = a - b; break;
      case '*': res = a * b; break;
      case '/':
        if (b === 0) {
          // comportamento desejado: limpar e mostrar erro breve
          current = 'Erro';
          previous = '';
          operator = null;
          waitingForNew = true;
          updateDisplay();
          setTimeout(clearAll, 1200);
          return;
        }
        res = a / b; break;
      default: return;
    }
    res = roundSafe(res, 12);
    current = String(res);
    previous = '';
    operator = null;
    waitingForNew = true;
  }

  function percent() {
    const val = toNumber(current);
    current = String(roundSafe(val / 100, 12));
    waitingForNew = true;
  }

  function toggleSign() {
    if (current === '0' || current === '0.0') return;
    if (String(current).startsWith('-')) current = String(current).slice(1);
    else current = '-' + current;
  }

  function clearAll() {
    current = '0';
    previous = '';
    operator = null;
    waitingForNew = false;
  }

  function backspace() {
    if (waitingForNew) {
      current = '0';
      waitingForNew = false;
      return;
    }
    if (current.length <= 1 || /^-?\d$/.test(current)) {
      current = '0';
      return;
    }
    current = current.slice(0, -1);
  }

  /* ---------- Evento de clique (delegation) ---------- */
  keysContainer.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button');
    if (!btn) return;

    // prioridade por classes, depois por texto
    if (btn.classList.contains('number')) {
      inputDigit(btn.textContent.trim());
      updateDisplay();
      return;
    }

    if (btn.classList.contains('zero')) {
      inputDigit('0');
      updateDisplay();
      return;
    }

    if (btn.classList.contains('op')) {
      const txt = btn.textContent.trim();
      // se for '=' compute, caso contrário operator
      if (txt === '=' || txt === '==') {
        compute();
      } else {
        setOperator(txt);
      }
      updateDisplay();
      return;
    }

    if (btn.classList.contains('func')) {
      const text = btn.textContent.trim().toLowerCase();
      // normalizar possíveis labels: 'x' = backspace, 'ac' = clear, '%' = percent, '+/-' = sign
      if (text === 'ac' || text === 'c') { clearAll(); updateDisplay(); return; }
      if (text === 'x' || text === '⌫' || text === 'back') { backspace(); updateDisplay(); return; }
      if (text === '%' ) { percent(); updateDisplay(); return; }
      if (text === '+/-' || text === '±') { toggleSign(); updateDisplay(); return; }
      // fallback: se tiver data-action no button
      const action = btn.dataset.action;
      if (action === 'clear') { clearAll(); updateDisplay(); return; }
      if (action === 'backspace') { backspace(); updateDisplay(); return; }
      if (action === 'percent') { percent(); updateDisplay(); return; }
      if (action === 'sign') { toggleSign(); updateDisplay(); return; }
    }

    // fallback: usar texto do botão pra decidir
    const t = btn.textContent.trim();
    if (/^\d$/.test(t)) { inputDigit(t); updateDisplay(); return; }
    if (t === '.') { inputDigit('.'); updateDisplay(); return; }
    if (t === '=') { compute(); updateDisplay(); return; }
    if (['+', '-', '×', 'x', '÷', '/', '*'].includes(t)) { setOperator(t); updateDisplay(); return; }
    if (t === '%') { percent(); updateDisplay(); return; }
    if (t.toLowerCase() === 'ac') { clearAll(); updateDisplay(); return; }
    if (t === 'X' || t === '⌫') { backspace(); updateDisplay(); return; }
  });

  /* ---------- Teclado ---------- */
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) return; // evita conflitos com atalhos
    const k = e.key;
    if (k >= '0' && k <= '9') { inputDigit(k); updateDisplay(); e.preventDefault(); return; }
    if (k === '.' || k === ',') { inputDigit('.'); updateDisplay(); e.preventDefault(); return; }
    if (k === 'Backspace') { backspace(); updateDisplay(); e.preventDefault(); return; }
    if (k === 'Escape') { clearAll(); updateDisplay(); e.preventDefault(); return; }
    if (k === 'Enter' || k === '=') { compute(); updateDisplay(); e.preventDefault(); return; }
    if (k === '%') { percent(); updateDisplay(); e.preventDefault(); return; }
    if (['+','-','*','/'].includes(k)) { setOperator(k); updateDisplay(); e.preventDefault(); return; }
  });

  /* ---------- Inicialização ---------- */
  updateDisplay();

  /* ---------- API pública (útil para testes) ---------- */
  // se alguém quiser chamar via console: window.Calc = { inputDigit, setOperator, compute, clearAll, percent, toggleSign }
  window.Calc = {
    inputDigit,
    setOperator,
    compute,
    clearAll,
    percent,
    toggleSign,
    getState: () => ({ current, previous, operator, waitingForNew })
  };
})();
