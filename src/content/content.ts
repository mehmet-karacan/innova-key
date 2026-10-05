import { newRequestId, PROTOCOL_VERSION } from '../shared/protocol';

// Isolated world; sayfaya kasa verisi veya kopru acilmaz. W01: yalniz el sikisma.
void chrome.runtime.sendMessage({ protocolVersion: PROTOCOL_VERSION, requestId: newRequestId(), type: 'CS_HELLO' });
