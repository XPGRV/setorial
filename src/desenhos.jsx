import React from 'react'

// Ícones de traço da casca: setores e botões
export const DESENHOS = {
  inicio: <><path d="M4 4h7v9H4z"/><path d="M15 4h5v5h-5z"/><path d="M15 13h5v7h-5z"/><path d="M4 17h7v3H4z"/></>,
  proteinas: <><path d="M16.4 13.7A6.5 6.5 0 1 0 6.28 6.6c-1.1 3.13-.78 3.9-3.18 6.08A3 3 0 0 0 5 18c4 0 8.4-1.8 11.4-4.3"/><path d="m18.5 6 2.19 4.5a6.48 6.48 0 0 1-2.29 7.2C15.4 20.2 11 22 7 22a3 3 0 0 1-2.68-1.66L2.4 16.5"/><circle cx="12.5" cy="8.5" r="2.5"/></>,
  rental: <><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></>,
  capitalgoods: <><path d="M3 19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5a.5.5 0 0 0-.769-.422l-4.462 2.844A.5.5 0 0 1 15 10.5v-2a.5.5 0 0 0-.769-.422L9.77 10.922A.5.5 0 0 1 9 10.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z"/><path className="v" d="M8 16h.01"/><path className="v" d="M12 16h.01"/><path className="v" d="M16 16h.01"/></>,
  transportes: <><rect x="4" y="3" width="16" height="16" rx="2"/><path d="M4 11h16M12 3v8M8 19l-2 3M18 22l-2-3M8 15h.01M16 15h.01"/></>,
  agro: <><path className="f2" d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3"/><path className="f1" d="M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4"/><path d="M5 21h14"/></>,
  software: <><path className="d" d="m18 16 4-4-4-4"/><path className="e" d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/></>,
  macro: <><path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949zM3 22h18"/><path className="v" d="M6 18v-7"/><path className="v" d="M10 18v-7"/><path className="v" d="M14 18v-7"/><path className="v" d="M18 18v-7"/></>,
  ir: <path d="M5 12h14M13 6l6 6-6 6"/>,
  seta: <path d="m9 6 6 6-6 6"/>,
  busca: <><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></>,
  lua: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>,
  sol: <><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.400 1.400M17.3 17.3l1.400 1.400M18.7 5.3l-1.400 1.400M6.7 17.3l-1.400 1.400"/></>,
  x: <path d="M6 6l12 12M18 6 6 18"/>,
  // telas vazias e de erro
  semrede: <><path d="M7 18h10.500a3.700 3.700 0 0 0 .5-7.400A6 6 0 0 0 6.500 9.300 4.400 4.400 0 0 0 7 18z"/><path d="M9.800 11.300l4.400 4.400M14.200 11.300l-4.400 4.400"/></>,
  semachado: <><circle cx="10.500" cy="10.500" r="7"/><path d="M15.600 15.600 21 21"/><path d="M6.800 12.400l2.300-2.600 2.200 1.700 2.900-3.500"/></>,
  semgrafico: <><path d="M3.500 4v16h17"/><path d="M6.500 15.500l3.500-4 3 2.200 2.500-3.200"/><path d="M18 3.200l1 2.100 2.300.3-1.700 1.600.4 2.300-2-1.100-2 1.100.4-2.300-1.700-1.600 2.300-.3z"/></>,
  grade: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>,
}
