import { createServer } from './server'
import { getConfig } from './utils/config'

const { port } = getConfig()
const app = createServer()

app.listen(port, () => {
	console.log(`[backend] listening on http://localhost:${port}`)
})


