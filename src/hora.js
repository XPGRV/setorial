import React from 'react'

// Luz da página inicial conforme a hora do dia (cores em mosaico.css)
const horaDoDia = h => (h >= 5 && h < 12 ? 'manha' : h >= 12 && h < 18 ? 'tarde' : 'noite')

export function useHora() {
  React.useEffect(() => {
    const acertar = () => { document.documentElement.dataset.hora = horaDoDia(new Date().getHours()) }
    acertar()
    const t = setInterval(acertar, 60e3)
    return () => clearInterval(t)
  }, [])
}
