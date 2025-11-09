// main.js - العملية الرئيسية لتطبيق Electron

const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const Datastore = require('nedb-promises');
const fs = require('fs');
const fetch = require('node-fetch');
const { machineIdSync } = require('node-machine-id');

// --- إعداد قاعدة البيانات المحلية ---
const dbPath = app.getPath('userData');
const db = {
    products: Datastore.create({ filename: path.join(dbPath, 'products.db'), autoload: true }),
    orders: Datastore.create({ filename: path.join(dbPath, 'orders.db'), autoload: true }),
    expenses: Datastore.create({ filename: path.join(dbPath, 'expenses.db'), autoload: true }),
    customers: Datastore.create({ filename: path.join(dbPath, 'customers.db'), autoload: true }),
    productMovements: Datastore.create({ filename: path.join(dbPath, 'productMovements.db'), autoload: true }),
    payments: Datastore.create({ filename: path.join(dbPath, 'payments.db'), autoload: true }),
    employees: Datastore.create({ filename: path.join(dbPath, 'employees.db'), autoload: true }),
    attendance: Datastore.create({ filename: path.join(dbPath, 'attendance.db'), autoload: true }),
    settings: Datastore.create({ filename: path.join(dbPath, 'settings.db'), autoload: true }),
    employeeFinancials: Datastore.create({ filename: path.join(dbPath, 'employeeFinancials.db'), autoload: true }),
    treasury: Datastore.create({ filename: path.join(dbPath, 'treasury.db'), autoload: true }),
    
    // NEW: Manufacturing System Databases
    rawMaterials: Datastore.create({ filename: path.join(dbPath, 'rawMaterials.db'), autoload: true }), // مخزون المواد الخام
    wipInventory: Datastore.create({ filename: path.join(dbPath, 'wipInventory.db'), autoload: true }), // مخزون الإنتاج تحت التشغيل
    suppliers: Datastore.create({ filename: path.join(dbPath, 'suppliers.db'), autoload: true }), // الموردين
    purchaseOrders: Datastore.create({ filename: path.join(dbPath, 'purchaseOrders.db'), autoload: true }), // أوردرات الشراء
    workOrders: Datastore.create({ filename: path.join(dbPath, 'workOrders.db'), autoload: true }), // أوامر التشغيل
    bom: Datastore.create({ filename: path.join(dbPath, 'bom.db'), autoload: true }), // وصفات التصنيع (Bill of Materials)
    materialMovements: Datastore.create({ filename: path.join(dbPath, 'materialMovements.db'), autoload: true }), // حركة المواد الخام
    productionBatches: Datastore.create({ filename: path.join(dbPath, 'productionBatches.db'), autoload: true }), // دفعات الإنتاج
};

let mainWindow;

// --- إنشاء نافذة التطبيق ---
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
        icon: path.join(__dirname, 'icon.ico')
    });
    
    mainWindow.loadFile('index.html');
    // mainWindow.webContents.openDevTools(); 
}

// --- IPC Handlers ---

// Print handler with preview window
ipcMain.handle('print-preview', async (event, content) => {
    const previewWindow = new BrowserWindow({
        width: 800,
        height: 600,
        parent: mainWindow,
        modal: true,
        show: false,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
        }
    });

    const htmlContent = `
        <html>
            <head>
                <title>معاينة الطباعة</title>
                <script src="https://cdn.tailwindcss.com"></script>
                <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap" rel="stylesheet">
                <style>
                    body { font-family: 'Cairo', sans-serif; }
                    @media print {
                        #print-btn { display: none !important; }
                    }
                </style>
            </head>
            <body class="bg-gray-200">
                <div class="container mx-auto p-4">
                    <button id="print-btn" onclick="window.print()" class="fixed top-2 right-2 bg-blue-600 text-white font-bold py-2 px-4 rounded-md hover:bg-blue-700">طباعة</button>
                    <div class="bg-white p-8 shadow-lg">
                        ${content}
                    </div>
                </div>
            </body>
        </html>
    `;

    previewWindow.loadURL("data:text/html;charset=UTF-8," + encodeURIComponent(htmlContent));
    previewWindow.once('ready-to-show', () => {
        previewWindow.show();
    });

    return new Promise(resolve => {
        previewWindow.on('closed', () => {
            resolve();
        });
    });
});


app.whenReady().then(createWindow);
app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// --- عمليات IPC (التواصل بين الواجهة والخلفية) ---

ipcMain.handle('db-find', async (event, collection, query = {}, sort = {}) => {
    if (!db[collection]) throw new Error(`Collection '${collection}' not found.`);
    return db[collection].find(query).sort(sort).exec();
});

ipcMain.handle('db-insert', async (event, collection, doc) => {
    if (!db[collection]) throw new Error(`Collection '${collection}' not found.`);
    const docToInsert = { ...doc, createdAt: new Date() };
    return db[collection].insert(docToInsert);
});

ipcMain.handle('db-update', async (event, collection, id, updates) => {
    if (!db[collection]) throw new Error(`Collection '${collection}' not found.`);
    const options = collection === 'settings' ? { upsert: true } : {};
    return db[collection].update({ _id: id }, { $set: updates }, options);
});

ipcMain.handle('db-increment', async(event, collection, id, field, amount) => {
    if (!db[collection]) throw new Error(`Collection '${collection}' not found.`);
    return db[collection].update({ _id: id }, { $inc: { [field]: amount } });
});

ipcMain.handle('db-remove', async (event, collection, id) => {
    if (!db[collection]) throw new Error(`Collection '${collection}' not found.`);
    return db[collection].remove({ _id: id }, {});
});

// --- Transactional Operations ---
ipcMain.handle('transaction-save-order', async (event, orderData, inventoryUpdates, customerUpdate) => {
    const newOrder = await db.orders.insert({ ...orderData, createdAt: new Date() });
    for (const update of inventoryUpdates) {
        await db.products.update({ _id: update.id }, { $inc: { quantity: -update.quantity } });
        await db.productMovements.insert({
            productId: update.id,
            productName: update.name,
            reason: `بيع في أوردر #${newOrder._id.substring(0, 8)}`,
            quantityChange: -update.quantity,
            createdAt: new Date()
        });
    }
    await db.customers.update({ _id: customerUpdate.id }, { $inc: { totalDue: customerUpdate.due } });
    
    // Add income to treasury
    if (orderData.amountPaid > 0) {
        await db.treasury.insert({
            type: 'income',
            description: `دفعة من أوردر #${newOrder._id.substring(0,8)} للعميل ${orderData.customerName}`,
            amount: orderData.amountPaid,
            createdAt: new Date()
        });
    }

    return newOrder;
});

ipcMain.handle('transaction-update-order', async (event, orderId, orderData, inventoryUpdates, customerUpdate) => {
    const originalOrder = await db.orders.findOne({ _id: orderId });

    await db.orders.update({ _id: orderId }, { $set: orderData });
    for (const update of inventoryUpdates) {
        if (update.quantityChange !== 0) {
            await db.products.update({ _id: update.id }, { $inc: { quantity: update.quantityChange } });
            await db.productMovements.insert({
                productId: update.id,
                productName: update.name,
                reason: `تعديل أوردر #${orderId.substring(0, 8)}`,
                quantityChange: update.quantityChange,
                createdAt: new Date()
            });
        }
    }
    await db.customers.update({ _id: customerUpdate.id }, { $inc: { totalDue: customerUpdate.dueDifference } });
    
    // Adjust treasury for payment difference
    const paymentDifference = orderData.amountPaid - originalOrder.amountPaid;
    if (paymentDifference !== 0) {
        await db.treasury.insert({
            type: paymentDifference > 0 ? 'income' : 'expense',
            description: `تعديل دفعة لأوردر #${orderId.substring(0,8)} للعميل ${orderData.customerName}`,
            amount: paymentDifference,
            createdAt: new Date()
        });
    }

    return true;
});

ipcMain.handle('delete-order-transaction', async (event, order) => {
    if(!order || !order.items) return false;
    for (const item of order.items) {
        await db.products.update({ _id: item._id }, { $inc: { quantity: item.quantity } });
        await db.productMovements.insert({
            productId: item._id,
            productName: item.name,
            reason: `إلغاء أوردر #${order._id.substring(0, 8)}`,
            quantityChange: item.quantity,
            createdAt: new Date()
        });
    }
    await db.customers.update({ _id: order.customerId }, { $inc: { totalDue: -order.amountDue } });

    // Revert payment from treasury
    if (order.amountPaid > 0) {
        await db.treasury.insert({
            type: 'expense',
            description: `إلغاء دفعة أوردر #${order._id.substring(0,8)} للعميل ${order.customerName}`,
            amount: -order.amountPaid,
            createdAt: new Date()
        });
    }

    await db.orders.remove({ _id: order._id }, {});
    return true;
});

ipcMain.handle('transaction-add-expense', async (event, expenseData) => {
    const newExpense = await db.expenses.insert({ ...expenseData, createdAt: new Date() });
    await db.treasury.insert({
        type: 'expense',
        description: expenseData.description,
        amount: -expenseData.amount, // Negative for expense
        createdAt: new Date()
    });
    return newExpense;
});

// NEW: Add customer payment transaction
ipcMain.handle('transaction-add-customer-payment', async (event, { customerId, customerName, amount, notes }) => {
    await db.payments.insert({ customerId, amount, notes, createdAt: new Date() });
    await db.customers.update({ _id: customerId }, { $inc: { totalDue: -amount } });
    await db.treasury.insert({
        type: 'income',
        description: `دفعة من العميل ${customerName}` + (notes ? `: ${notes}` : ''),
        amount: amount,
        createdAt: new Date()
    });
    return true;
});

// NEW: Add manual treasury transaction
ipcMain.handle('transaction-add-manual-treasury', async (event, { type, description, amount }) => {
    await db.treasury.insert({
        type,
        description,
        amount: type === 'income' ? amount : -amount,
        createdAt: new Date()
    });
    if (type === 'expense') {
        await db.expenses.insert({ description, amount, createdAt: new Date() });
    }
    return true;
});

// NEW: Delete expense transaction
ipcMain.handle('transaction-delete-expense', async (event, expenseId) => {
    const expense = await db.expenses.findOne({ _id: expenseId });
    if (!expense) return false;

    await db.expenses.remove({ _id: expenseId }, {});

    await db.treasury.insert({
        type: 'income', // Reverting an expense is an income
        description: `إلغاء مصروف: ${expense.description}`,
        amount: expense.amount, // Positive amount to add it back
        createdAt: new Date()
    });

    return true;
});

ipcMain.handle('transaction-add-employee-financial', async (event, { employeeId, employeeName, notes, amount }) => {
    await db.employeeFinancials.insert({ employeeId, notes, amount, createdAt: new Date() });
    
    const expenseAmount = Math.abs(amount);
    const expenseDescription = `ماليات للعامل ${employeeName}: ${notes}`;
    await db.expenses.insert({ description: expenseDescription, amount: expenseAmount, createdAt: new Date() });
    await db.treasury.insert({
        type: 'expense',
        description: expenseDescription,
        amount: -expenseAmount,
        createdAt: new Date()
    });
    return true;
});

ipcMain.handle('transaction-settle-employee-week', async (event, { employeeId, employeeName, settlementAmount }) => {
    const settlementNotes = `تصفية حساب الأسبوع - ${new Date().toLocaleDateString('ar-EG')}`;
    
    await db.employeeFinancials.insert({ 
        employeeId, 
        notes: settlementNotes, 
        amount: -settlementAmount, 
        createdAt: new Date() 
    });
    
    await db.expenses.insert({
        description: `راتب/تصفية حساب لـ: ${employeeName}`,
        amount: settlementAmount,
        createdAt: new Date()
    });
    
    await db.treasury.insert({
        type: 'expense',
        description: `راتب/تصفية حساب لـ: ${employeeName}`,
        amount: -settlementAmount,
        createdAt: new Date()
    });
    
    return true;
});

// --- File System Operations ---
ipcMain.handle('export-data', async (event, dataType, data) => {
    const { filePath } = await dialog.showSaveDialog({
        title: `تصدير ${dataType}`,
        defaultPath: `${dataType}-${new Date().toISOString().slice(0, 10)}.csv`,
        filters: [{ name: 'CSV Files', extensions: ['csv'] }]
    });

    if (filePath) {
        try {
            if (data.length === 0) return { success: false, message: 'لا توجد بيانات للتصدير' };
            const BOM = "\uFEFF"; // To support Arabic characters in Excel
            const headers = Object.keys(data[0]).join(',');
            const rows = data.map(obj =>
                Object.values(obj).map(val => {
                    const strVal = String(val || '').replace(/,/g, ';'); // Replace comma to avoid issues
                    return `"${strVal.replace(/"/g, '""')}"`; // Handle quotes
                }).join(',')
            );
            const csvContent = BOM + headers + '\n' + rows.join('\n');
            fs.writeFileSync(filePath, csvContent);
            return { success: true, path: filePath };
        } catch (error) {
            return { success: false, message: error.message };
        }
    }
    return { success: false, message: 'تم إلغاء العملية' };
});

ipcMain.handle('backup-data', async (event) => {
    const { filePath } = await dialog.showSaveDialog({
        title: 'حفظ نسخة احتياطية',
        defaultPath: `backup-${new Date().toISOString().slice(0, 10)}.json`,
        filters: [{ name: 'JSON Backup', extensions: ['json'] }]
    });

    if(filePath) {
        try {
            const allData = {};
            for (const key in db) {
                allData[key] = await db[key].find({}).exec();
            }
            fs.writeFileSync(filePath, JSON.stringify(allData, null, 2));
            return { success: true, path: filePath };
        } catch (error) {
             return { success: false, message: error.message };
        }
    }
     return { success: false, message: 'تم إلغاء النسخ الاحتياطي' };
});

ipcMain.handle('restore-data', async () => {
    const { filePaths } = await dialog.showOpenDialog({
        title: 'استعادة نسخة احتياطية',
        properties: ['openFile'],
        filters: [{ name: 'JSON Backup', extensions: ['json'] }]
    });

    if(filePaths && filePaths.length > 0) {
        const filePath = filePaths[0];
        try {
            const backupData = JSON.parse(fs.readFileSync(filePath));
             for (const key in backupData) {
                if (db[key]) {
                    await db[key].remove({}, { multi: true });
                    if (Array.isArray(backupData[key])) {
                        await db[key].insert(backupData[key]);
                    }
                }
            }
            // Reload the window to reflect changes
            mainWindow.webContents.reload();
            return { success: true };
        } catch (error) {
            return { success: false, message: 'ملف نسخة احتياطية غير صالح أو تالف. ' + error.message };
        }
    }
    return { success: false, message: 'تم إلغاء الاستعادة' };
});

// NEW: Clear All Data handler
ipcMain.handle('clear-all-data', async () => {
    const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        buttons: ['نعم، امسح كل شيء', 'إلغاء'],
        defaultId: 1,
        title: 'تأكيد مسح جميع البيانات',
        message: 'هل أنت متأكد تماماً؟',
        detail: 'سيتم حذف جميع المنتجات، الأوردرات، العملاء، والمصروفات بشكل نهائي. لا يمكن التراجع عن هذا الإجراء.',
    });

    if (response === 0) { // If user clicked "Yes, delete everything"
        try {
            for (const key in db) {
                await db[key].remove({}, { multi: true });
            }
            // Reload the window to reflect changes
            mainWindow.webContents.reload();
            return { success: true };
        } catch (error) {
            return { success: false, message: 'حدث خطأ أثناء مسح البيانات: ' + error.message };
        }
    } else {
        return { success: false, message: 'تم إلغاء العملية' };
    }
});

ipcMain.handle('select-logo', async () => {
    const { filePaths } = await dialog.showOpenDialog({
        title: 'اختر شعار المصنع',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }]
    });

    if (filePaths && filePaths.length > 0) {
        try {
            const filePath = filePaths[0];
            const fileData = fs.readFileSync(filePath);
            const base64Data = Buffer.from(fileData).toString('base64');
            const mimeType = path.extname(filePath).substring(1);
            return `data:image/${mimeType};base64,${base64Data}`;
        } catch (error) {
            console.error('Failed to read logo file:', error);
            return null;
        }
    }
    return null;
});

// NEW: Manufacturing System IPC Handlers

// --- Supplier Management ---
ipcMain.handle('supplier-create', async (event, supplierData) => {
    return await db.suppliers.insert({
        ...supplierData,
        totalDue: 0, // إجمالي المستحق للمورد
        createdAt: new Date()
    });
});

ipcMain.handle('supplier-update', async (event, supplierId, updates) => {
    return await db.suppliers.update({ _id: supplierId }, { $set: updates });
});

// --- Raw Materials Management ---
ipcMain.handle('raw-material-add', async (event, materialData) => {
    return await db.rawMaterials.insert({
        ...materialData,
        quantity: 0,
        totalValue: 0,
        avgCostPerUnit: 0,
        createdAt: new Date()
    });
});

// --- Purchase Order Transaction ---
ipcMain.handle('transaction-purchase-order', async (event, purchaseData) => {
    const { supplierId, supplierName, items, totalAmount, amountPaid, notes } = purchaseData;
    
    // إنشاء أوردر شراء
    const newPurchaseOrder = await db.purchaseOrders.insert({
        supplierId,
        supplierName,
        items,
        totalAmount,
        amountPaid,
        amountDue: totalAmount - amountPaid,
        notes,
        status: 'مستلم', // أو 'معلق' أو 'ملغي'
        createdAt: new Date()
    });

    // تحديث مخزون المواد الخام
    for (const item of items) {
        const material = await db.rawMaterials.findOne({ _id: item.materialId });
        if (material) {
            const newQuantity = material.quantity + item.quantity;
            const newTotalValue = material.totalValue + (item.quantity * item.unitCost);
            const newAvgCost = newTotalValue / newQuantity;

            await db.rawMaterials.update(
                { _id: item.materialId }, 
                { 
                    $set: { 
                        quantity: newQuantity,
                        totalValue: newTotalValue,
                        avgCostPerUnit: newAvgCost
                    }
                }
            );

            // تسجيل حركة المادة الخام
            await db.materialMovements.insert({
                materialId: item.materialId,
                materialName: item.materialName,
                reason: `شراء من المورد ${supplierName} - أوردر #${newPurchaseOrder._id.substring(0, 8)}`,
                quantityChange: item.quantity,
                unitCost: item.unitCost,
                totalCost: item.quantity * item.unitCost,
                createdAt: new Date()
            });
        }
    }

    // تحديث حساب المورد
    await db.suppliers.update(
        { _id: supplierId }, 
        { $inc: { totalDue: totalAmount - amountPaid } }
    );

    // تسجيل في الخزينة إذا تم الدفع
    if (amountPaid > 0) {
        await db.treasury.insert({
            type: 'expense',
            description: `شراء مواد خام من ${supplierName} - أوردر #${newPurchaseOrder._id.substring(0, 8)}`,
            amount: -amountPaid,
            createdAt: new Date()
        });
        // Also record in expenses so it appears in reports
        await db.expenses.insert({
            description: `شراء مواد خام من ${supplierName} - أوردر #${newPurchaseOrder._id.substring(0, 8)}`,
            amount: amountPaid,
            createdAt: new Date()
        });
    }

    return newPurchaseOrder;
});

// --- Work Order Transaction (Production) ---
ipcMain.handle('transaction-work-order', async (event, workOrderData) => {
    const { 
        bomId, 
        productName, 
        targetQuantity, 
        inputMaterials, 
        outputProducts, 
        wastePercentage,
        laborCost,
        overheadCost,
        notes 
    } = workOrderData;

    // إنشاء أمر تشغيل
    const newWorkOrder = await db.workOrders.insert({
        bomId,
        productName,
        targetQuantity,
        actualQuantity: 0,
        inputMaterials,
        outputProducts,
        wastePercentage: wastePercentage || 0,
        laborCost: laborCost || 0,
        overheadCost: overheadCost || 0,
        totalCost: 0,
        status: 'جديد', // 'قيد التنفيذ', 'مكتمل', 'ملغي'
        notes,
        createdAt: new Date()
    });

    return newWorkOrder;
});

// --- Execute Work Order (Process Materials) ---
ipcMain.handle('execute-work-order', async (event, workOrderId, actualOutputs) => {
    const workOrder = await db.workOrders.findOne({ _id: workOrderId });
    if (!workOrder) throw new Error('أمر التشغيل غير موجود');

    let totalMaterialCost = 0;

    // سحب المواد من المخزون حسب الوصفة
    for (const material of workOrder.inputMaterials) {
        if (material.stage === 'raw') {
            // سحب من المواد الخام
            const rawMaterial = await db.rawMaterials.findOne({ _id: material.materialId });
            if (!rawMaterial || rawMaterial.quantity < material.requiredQuantity) {
                throw new Error(`كمية غير كافية من المادة الخام: ${material.materialName}`);
            }

            const materialCost = material.requiredQuantity * rawMaterial.avgCostPerUnit;
            totalMaterialCost += materialCost;

            await db.rawMaterials.update(
                { _id: material.materialId },
                { $inc: { quantity: -material.requiredQuantity, totalValue: -materialCost } }
            );

            // تسجيل الحركة
            await db.materialMovements.insert({
                materialId: material.materialId,
                materialName: material.materialName,
                reason: `استخدام في أمر تشغيل #${workOrderId.substring(0, 8)} - ${workOrder.productName}`,
                quantityChange: -material.requiredQuantity,
                unitCost: rawMaterial.avgCostPerUnit,
                totalCost: -materialCost,
                createdAt: new Date()
            });

        } else if (material.stage === 'wip') {
            // سحب من الإنتاج تحت التشغيل
            const wipItem = await db.wipInventory.findOne({ _id: material.materialId });
            if (!wipItem || wipItem.quantity < material.requiredQuantity) {
                throw new Error(`كمية غير كافية من المنتج تحت التشغيل: ${material.materialName}`);
            }

            const materialCost = material.requiredQuantity * wipItem.avgCostPerUnit;
            totalMaterialCost += materialCost;

            await db.wipInventory.update(
                { _id: material.materialId },
                { $inc: { quantity: -material.requiredQuantity, totalValue: -materialCost } }
            );
        }
    }

    // إضافة النواتج للمخزون المناسب
    for (const output of actualOutputs) {
        const unitCost = (totalMaterialCost + workOrder.laborCost + workOrder.overheadCost) / output.quantity;

        if (output.stage === 'wip') {
            // إضافة للإنتاج تحت التشغيل
            let wipItem = await db.wipInventory.findOne({ name: output.productName });
            if (!wipItem) {
                wipItem = await db.wipInventory.insert({
                    name: output.productName,
                    unit: output.unit,
                    quantity: 0,
                    totalValue: 0,
                    avgCostPerUnit: 0,
                    createdAt: new Date()
                });
            }

            const newQuantity = wipItem.quantity + output.quantity;
            const newTotalValue = wipItem.totalValue + (output.quantity * unitCost);
            const newAvgCost = newTotalValue / newQuantity;

            await db.wipInventory.update(
                { _id: wipItem._id },
                { 
                    $set: { 
                        quantity: newQuantity,
                        totalValue: newTotalValue,
                        avgCostPerUnit: newAvgCost
                    }
                }
            );

        } else if (output.stage === 'finished') {
            // إضافة للمنتج النهائي
            const product = await db.products.findOne({ name: output.productName });
            if (product) {
                await db.products.update(
                    { _id: product._id },
                    { $inc: { quantity: output.quantity } }
                );

                await db.productMovements.insert({
                    productId: product._id,
                    productName: product.name,
                    reason: `إنتاج من أمر تشغيل #${workOrderId.substring(0, 8)}`,
                    quantityChange: output.quantity,
                    createdAt: new Date()
                });
            }
        }
    }

    // تحديث حالة أمر التشغيل
    const totalCost = totalMaterialCost + workOrder.laborCost + workOrder.overheadCost;
    await db.workOrders.update(
        { _id: workOrderId },
        { 
            $set: { 
                status: 'مكتمل',
                actualQuantity: actualOutputs.reduce((sum, output) => sum + output.quantity, 0),
                totalCost: totalCost,
                completedAt: new Date()
            }
        }
    );

    return { success: true, totalCost };
});

// --- BOM (Bill of Materials) Management ---
ipcMain.handle('bom-create', async (event, bomData) => {
    return await db.bom.insert({
        ...bomData,
        createdAt: new Date(),
        isActive: true
    });
});

ipcMain.handle('bom-update', async (event, bomId, updates) => {
    return await db.bom.update({ _id: bomId }, { $set: updates });
});

// --- License Activation ---
ipcMain.on('activate-license', async (event, licenseKey) => {
    const hwid = machineIdSync();
    const url = 'https://your-server.onrender.com/activate';
    try {
        const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ licenseKey, hardwareId: hwid })
        });
        const data = await resp.json();
        if (data && data.status === 'success') {
            const licenseObj = { key: licenseKey, hwid };
            const userDir = app.getPath('userData');
            const filePath = path.join(userDir, 'license.json');
            try {
                fs.writeFileSync(filePath, JSON.stringify(licenseObj, null, 2), 'utf8');
            } catch (e) {
                event.reply('activation-result', { status: 'error', message: 'Failed to save license file' });
                return;
            }
            event.reply('activation-result', { status: 'success', message: data.message || 'Activation successful' });
        } else {
            event.reply('activation-result', { status: 'error', message: (data && data.message) || 'Activation failed' });
        }
    } catch (err) {
        event.reply('activation-result', { status: 'error', message: err.message || 'Network error' });
    }
});

