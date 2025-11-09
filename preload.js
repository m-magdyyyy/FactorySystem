const { contextBridge, ipcRenderer } = require('electron');

// --- Expose a secure API to the renderer process ---
contextBridge.exposeInMainWorld('db', {
  // --- Basic CRUD Operations ---
  find: (collection, query = {}, sort = {}) => ipcRenderer.invoke('db-find', collection, query, sort),
  insert: (collection, doc) => ipcRenderer.invoke('db-insert', collection, doc),
  update: (collection, id, updates) => ipcRenderer.invoke('db-update', collection, id, updates),
  remove: (collection, id) => ipcRenderer.invoke('db-remove', collection, id),
  increment: (collection, id, field, amount) => ipcRenderer.invoke('db-increment', collection, id, field, amount),

  // --- Complex Transactional Operations ---
  saveOrderTransaction: (orderData, inventoryUpdates, customerUpdate) => 
    ipcRenderer.invoke('transaction-save-order', orderData, inventoryUpdates, customerUpdate),
    
  updateOrderTransaction: (orderId, orderData, inventoryUpdates, customerUpdate) => 
    ipcRenderer.invoke('transaction-update-order', orderId, orderData, inventoryUpdates, customerUpdate),
    
  deleteOrderTransaction: (order) => ipcRenderer.invoke('delete-order-transaction', order),

  // NEW: Expense and Financial Transactions
  addExpenseTransaction: (expenseData) => ipcRenderer.invoke('transaction-add-expense', expenseData),
  addCustomerPaymentTransaction: (paymentData) => ipcRenderer.invoke('transaction-add-customer-payment', paymentData),
  addManualTreasuryTransaction: (transactionData) => ipcRenderer.invoke('transaction-add-manual-treasury', transactionData),
  deleteExpenseTransaction: (expenseId) => ipcRenderer.invoke('transaction-delete-expense', expenseId),
  addEmployeeFinancialTransaction: (financialData) => ipcRenderer.invoke('transaction-add-employee-financial', financialData),
  settleEmployeeWeekTransaction: (settlementData) => ipcRenderer.invoke('transaction-settle-employee-week', settlementData),

  // --- File System Operations ---
  exportData: (dataType, data) => ipcRenderer.invoke('export-data', dataType, data),
  backupData: () => ipcRenderer.invoke('backup-data'),
  restoreData: () => ipcRenderer.invoke('restore-data'),
  clearAllData: () => ipcRenderer.invoke('clear-all-data'),

  // Logo and Print
  selectLogo: () => ipcRenderer.invoke('select-logo'),
  printPreview: (content) => ipcRenderer.invoke('print-preview', content),

  // NEW: Manufacturing System Operations
  // --- Supplier Management ---
  createSupplier: (supplierData) => ipcRenderer.invoke('supplier-create', supplierData),
  updateSupplier: (supplierId, updates) => ipcRenderer.invoke('supplier-update', supplierId, updates),

  // --- Raw Materials Management ---
  addRawMaterial: (materialData) => ipcRenderer.invoke('raw-material-add', materialData),

  // --- Purchase Orders ---
  createPurchaseOrder: (purchaseData) => ipcRenderer.invoke('transaction-purchase-order', purchaseData),

  // --- Work Orders and Production ---
  createWorkOrder: (workOrderData) => ipcRenderer.invoke('transaction-work-order', workOrderData),
  executeWorkOrder: (workOrderId, actualOutputs) => ipcRenderer.invoke('execute-work-order', workOrderId, actualOutputs),

  // --- BOM (Bill of Materials) ---
  createBOM: (bomData) => ipcRenderer.invoke('bom-create', bomData),
  updateBOM: (bomId, updates) => ipcRenderer.invoke('bom-update', bomId, updates),

  // License activation
  activateLicense: (licenseKey) => ipcRenderer.send('activate-license', licenseKey),
  onActivationResult: (callback) => {
    const listener = (event, payload) => callback(payload);
    ipcRenderer.on('activation-result', listener);
    return () => ipcRenderer.removeListener('activation-result', listener);
  }
});

// --- Signal to the renderer that the API is ready ---
window.addEventListener('DOMContentLoaded', () => {
    window.dispatchEvent(new Event('electron-api-ready'));
});

