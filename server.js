const express = require('express');
const os = require('os');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Serve todos os arquivos estáticos da raiz do projeto (index.html, main.css, assets, vendor, etc.)
app.use(express.static(path.join(__dirname), {
	extensions: ['html'],
}));

// Fallback de rotas limpas para o Studio (/studio e /studio/:envId)
app.get(['/studio', '/studio/:envId'], (_req, res) => {
	res.sendFile(path.join(__dirname, 'studio.html'));
});

// Fallback de rotas limpas para ambientes do Viewer (/:envId, ex: /entrada)
app.get('/:envId', (req, res, next) => {
	if (req.params.envId.includes('.')) {
		next();
		return;
	}
	res.sendFile(path.join(__dirname, 'index.html'));
});

function getLocalWifiIps() {
	const interfaces = os.networkInterfaces();
	const ips = [];

	for (const [name, addrs] of Object.entries(interfaces)) {
		if (!addrs) continue;
		for (const addr of addrs) {
			if (addr.family === 'IPv4' && !addr.internal) {
				ips.push({ name, address: addr.address });
			}
		}
	}

	return ips;
}

app.listen(PORT, HOST, () => {
	console.log('\nServidor Católico 360 rodando!');
	console.log(`- Local (Mac):   http://localhost:${PORT}`);

	const wifiIps = getLocalWifiIps();
	if (wifiIps.length > 0) {
		for (const { name, address } of wifiIps) {
			console.log(`- Wi-Fi (${name}): http://${address}:${PORT}`);
		}
	} else {
		console.log('- Nenhum IP de rede local encontrado (verifique o Wi-Fi).');
	}

	console.log('\nAbra o link "Wi-Fi" no navegador do seu celular (na mesma rede).\n');
});
