document.getElementById('ac')?.addEventListener('click', () => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('vault.html') });
});
