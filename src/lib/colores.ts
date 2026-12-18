// Colores habituales de cada candidatura (convención de prensa; sin valoración política).
const COLORES: [RegExp, string][] = [
  [/^PP$/, '#1d84ce'], [/^PSOE|PSC|PSdeG/, '#e30613'], [/^VOX/, '#5ac035'], [/SUMAR/, '#e51c55'],
  [/^FA$|FRENTE AMPLIO/, '#d6287b'], [/ADELANTE ANDALUC/, '#00a14b'], [/COMPROM.S/, '#e2711d'],
  [/^ERC/, '#ffb232'], [/JUNTS|JxCAT/, '#00c3b2'], [/BILDU/, '#00d0b6'], [/PNV/, '#2e8b57'],
  [/^BNG/, '#76b3dd'], [/^CCa|COALICI.N CANARIA|^CC$/, '#ffd700'], [/^UPN/, '#2a52be'],
  [/^PACMA/, '#9acd32'], [/^C'?s$|CIUDADANOS/, '#eb6109'], [/PODEMOS|^UP$|UNIDAS|ECP|EN COM. PODEM|EN MAREA|COMPROM.S-PODEMOS/, '#6b2e68'], [/M.S PA.S|MÁS MADRID|MAS MADRID/, '#0fdea0'], [/^IU|IZQUIERDA UNIDA/, '#a5182b'], [/^CDC|DL$|CONVERG|^CIU$/i, '#18307b'], [/^CM$/, '#20b2aa'], [/^CS$/i, '#eb6109'], [/CUP/, '#ffed00'], [/^NC|NUEVA CANARIAS/, '#8fbc8f'], [/^FO$|FRENTE OBRERO/, '#8b0000'],
  [/^SALF|SE ACAB/, '#6b4f2a'], [/^BLANCOS|ESCA.OS EN BLANCO/, '#cccccc'], [/^PCTE/, '#b22222'], [/^PUM\+J/, '#7d3c98'],
]
const NEUTROS = ['#8d99ae', '#a68a64', '#6d8a96', '#9b8bb4', '#7f9c82', '#b08968', '#8e7dbe', '#a0a0a0']

export function colorPartido(siglas: string, i = 0): string {
  const s = siglas.toUpperCase()
  for (const [re, c] of COLORES) if (re.test(s)) return c
  return NEUTROS[i % NEUTROS.length]
}

// Escalas secuencial y divergente (cividis-like / RdBu suave), legibles en modo claro y oscuro.
export const SECUENCIAL = ['#f7fbff', '#d0e1f2', '#9cc9e2', '#5ba3cf', '#2b7bba', '#0b559f', '#08306b']
export const DIVERGENTE = ['#b2182b', '#ef8a62', '#fddbc7', '#f7f7f7', '#d1e5f0', '#67a9cf', '#2166ac']
export const SIN_DATO = '#9ca3af'
