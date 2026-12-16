function cell(value: string | number) {
  const text = String(value ?? "")
  if (/[;"\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`
  return text
}

export function csvMoney(value: number) {
  return (Number(value) || 0).toFixed(2).replace(".", ",")
}

export function csvFile(name: string, start?: string, end?: string) {
  if (!start || !end) return `${name}.csv`
  return `${name}-${start}-${end}.csv`
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const lines = [headers, ...rows].map((row) => row.map(cell).join(";")).join("\r\n")
  const blob = new Blob([`\uFEFF${lines}`], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
