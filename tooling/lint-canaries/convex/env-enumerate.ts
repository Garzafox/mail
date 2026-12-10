export const copy = { ...process.env }
export const names = Object.keys(process.env)
export const pairs = Object.entries(process.env)
export const { ...rest } = process.env
for (const key in process.env) console.log(key)
