import { useEffect, useRef } from 'react'
import * as echarts from 'echarts'
import { useTema } from '../tema'

export function Chart({ option, height = 300, onClick }: { option: echarts.EChartsOption; height?: number | string; onClick?: (p: unknown) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const inst = useRef<echarts.ECharts | null>(null)
  const { oscuro } = useTema()
  useEffect(() => {
    if (!ref.current) return
    inst.current = echarts.init(ref.current, oscuro ? 'dark' : undefined, { renderer: 'canvas' })
    const ro = new ResizeObserver(() => inst.current?.resize())
    ro.observe(ref.current)
    return () => { ro.disconnect(); inst.current?.dispose() }
  }, [oscuro])
  useEffect(() => {
    inst.current?.setOption({ backgroundColor: 'transparent', textStyle: { fontFamily: 'Inter, system-ui' }, ...option }, true)
  }, [option, oscuro])
  useEffect(() => {
    if (!onClick || !inst.current) return
    inst.current.on('click', onClick)
    return () => { inst.current?.off('click', onClick) }
  }, [onClick, oscuro])
  return <div ref={ref} style={{ height, width: '100%' }} />
}
