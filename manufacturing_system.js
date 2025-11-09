// Ensure caches exist in this scope
let suppliersCache = Array.isArray(window.suppliersCache) ? window.suppliersCache : [];
let rawMaterialsCache = Array.isArray(window.rawMaterialsCache) ? window.rawMaterialsCache : [];
let bomCache = Array.isArray(window.bomCache) ? window.bomCache : [];
let workOrdersCache = Array.isArray(window.workOrdersCache) ? window.workOrdersCache : [];
let wipInventoryCache = Array.isArray(window.wipInventoryCache) ? window.wipInventoryCache : [];

// Loaders to refresh caches and re-render (used by buttons)
async function loadSuppliersData() {
    try {
        suppliersCache = await window.db.find('suppliers', {}, { name: 1 });
        renderSuppliersList();
    } catch (err) { console.error('loadSuppliersData error', err); }
}
async function loadRawMaterialsData() {
    try {
        rawMaterialsCache = await window.db.find('rawMaterials', {}, { name: 1 });
        renderRawMaterialsList();
        updatePurchaseMaterialSelects();
    } catch (err) { console.error('loadRawMaterialsData error', err); }
}
async function loadWIPInventoryData() {
    try {
        wipInventoryCache = await window.db.find('wipInventory', {}, { name: 1 });
        console.log('Loaded WIP inventory items:', wipInventoryCache.length);
        renderWIPInventoryList();
    } catch (error) {
        console.error('Error loading WIP inventory:', error);
        showToast('خطأ في تحميل بيانات الإنتاج تحت التشغيل', 'error');
    }
}

async function loadBOMData() {
    try {
        bomCache = await window.db.find('bom', {}, { createdAt: -1 });
        renderBOMList();
    } catch (error) {
        console.error('Error loading BOM data:', error);
        showToast('خطأ في تحميل وصفات الإنتاج', 'error');
    }
}

function renderWIPInventoryList() {
    const container = document.getElementById('wip-inventory-list');
    if (!container) {
        console.warn('WIP inventory container not found');
        return;
    }
    
    console.log('Rendering WIP inventory list, items:', wipInventoryCache.length);
    
    if (wipInventoryCache.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-center py-8 col-span-3">لا يوجد إنتاج تحت التشغيل</p>';
        return;
    }

    container.innerHTML = wipInventoryCache.map(item => `
        <div class="bg-white p-4 rounded-lg border shadow-sm">
            <h5 class="font-semibold text-gray-800 mb-2">${item.name}</h5>
            <div class="space-y-1 text-sm text-gray-600">
                <p><span class="font-medium">الكمية:</span> ${item.quantity} ${item.unit}</p>
                <p><span class="font-medium">القيمة الإجمالية:</span> ${formatCurrency(item.totalValue)} ج.م</p>
                <p><span class="font-medium">متوسط التكلفة:</span> ${formatCurrency(item.avgCostPerUnit)} ج.م/${item.unit}</p>
                <p><span class="font-medium">تاريخ الإنشاء:</span> ${formatDate(item.createdAt)}</p>
            </div>
            <div class="flex gap-2 mt-3">
                <button onclick="editWIPItem('${item._id}')" class="flex-1 bg-blue-600 text-white text-xs py-2 px-3 rounded hover:bg-blue-700">
                    تعديل
                </button>
                <button onclick="moveToFinished('${item._id}')" class="flex-1 bg-green-600 text-white text-xs py-2 px-3 rounded hover:bg-green-700">
                    نقل للمنتجات النهائية
                </button>
            </div>
        </div>
    `).join('');
}

function renderBOMList() {
    const container = document.getElementById('bom-list');
    if (bomCache.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-center py-4">لا توجد وصفات إنتاج مسجلة</p>';
        return;
    }

    container.innerHTML = bomCache.map(bom => `
        <div class="bg-white p-3 rounded-lg border shadow-sm">
            <div class="flex justify-between items-start mb-2">
                <div>
                    <h5 class="font-semibold text-gray-800">${bom.productName}</h5>
                    <p class="text-sm text-gray-600">كمية الإنتاج: ${bom.outputQuantity}</p>
                    <p class="text-sm text-gray-600">عدد المواد: ${bom.materials?.length || 0}</p>
                    ${bom.laborCost ? `<p class="text-xs text-blue-600">تكلفة العمالة: ${formatCurrency(bom.laborCost)} ج.م</p>` : ''}
                </div>
                <span class="text-xs px-2 py-1 rounded ${bom.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}">
                    ${bom.isActive ? 'نشط' : 'غير نشط'}
                </span>
            </div>
            <div class="flex gap-2">
                <button onclick="editBOM('${bom._id}')" class="flex-1 text-xs bg-blue-600 text-white py-1 px-2 rounded hover:bg-blue-700">
                    تعديل
                </button>
                <button onclick="createWorkOrderFromBOM('${bom._id}')" class="flex-1 text-xs bg-emerald-600 text-white py-1 px-2 rounded hover:bg-emerald-700">
                    إنشاء أمر تشغيل
                </button>
                <button onclick="toggleBOMStatus('${bom._id}', ${!bom.isActive})" class="flex-1 text-xs bg-gray-600 text-white py-1 px-2 rounded hover:bg-gray-700">
                    ${bom.isActive ? 'إلغاء تفعيل' : 'تفعيل'}
                </button>
            </div>
        </div>
    `).join('');
}

function renderWorkOrdersList() {
    const container = document.getElementById('work-orders-list');
    if (workOrdersCache.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-center py-4">لا توجد أوامر تشغيل</p>';
        return;
    }

    container.innerHTML = workOrdersCache.map(wo => {
        const statusColors = {
            'جديد': 'bg-blue-100 text-blue-800',
            'قيد التنفيذ': 'bg-yellow-100 text-yellow-800',
            'في انتظار المواد': 'bg-orange-100 text-orange-800',
            'مكتمل': 'bg-green-100 text-green-800',
            'ملغي': 'bg-red-100 text-red-800'
        };
        
        return `
            <div class="bg-white p-3 rounded-lg border shadow-sm">
                <div class="flex justify-between items-start mb-2">
                    <div>
                        <h5 class="font-semibold text-gray-800">${wo.productName || '—'}</h5>
                        <p class="text-sm text-gray-600">الكمية المستهدفة: ${(wo.targetQuantity != null ? wo.targetQuantity : '—')}</p>
                        <p class="text-sm text-gray-600">الكمية المنتجة: ${(wo.actualQuantity != null ? wo.actualQuantity : 0)}</p>
                        <p class="text-xs text-gray-500">تاريخ الإنشاء: ${formatDate(wo.createdAt)}</p>
                        ${wo.totalCost ? `<p class="text-xs text-green-600">التكلفة: ${formatCurrency(wo.totalCost)} ج.م</p>` : ''}
                    </div>
                    <span class="text-xs px-2 py-1 rounded ${statusColors[wo.status] || 'bg-gray-100 text-gray-800'}">
                        ${wo.status}
                    </span>
                </div>
                <div class="flex gap-2">
                    ${['جديد','في انتظار المواد'].includes(wo.status) ? `
                        <button onclick="editWorkOrder('${wo._id}')" class="flex-1 text-xs bg-blue-600 text-white py-1 px-2 rounded hover:bg-blue-700">تعديل</button>
                    ` : ''}
                    ${wo.status === 'جديد' ? `
                        <button onclick="executeWorkOrder('${wo._id}')" class="flex-1 text-xs bg-emerald-600 text-white py-1 px-2 rounded hover:bg-emerald-700">
                            تنفيذ
                        </button>
                    ` : ''}
                    <button onclick="viewWorkOrderDetails('${wo._id}')" class="flex-1 text-xs bg-gray-600 text-white py-1 px-2 rounded hover:bg-gray-700">
                        التفاصيل
                    </button>
                    ${['جديد','في انتظار المواد'].includes(wo.status) ? `
                        <button onclick="deleteWorkOrder('${wo._id}')" class="flex-1 text-xs bg-red-600 text-white py-1 px-2 rounded hover:bg-red-700">
                            حذف
                        </button>
                    ` : ''}
                    ${wo.status === 'جديد' ? `
                        <button onclick="cancelWorkOrder('${wo._id}')" class="flex-1 text-xs bg-red-600 text-white py-1 px-2 rounded hover:bg-red-700">
                            إلغاء
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// Helper functions for suppliers
async function loadSuppliersForPurchase() {
    const select = document.getElementById('purchase-supplier');
    select.innerHTML = '<option value="">اختر مورد</option>';
    
    if (suppliersCache.length === 0) {
        await loadSuppliersData();
    }
    
    suppliersCache.forEach(supplier => {
        const option = document.createElement('option');
        option.value = supplier._id;
        option.textContent = supplier.name;
        option.dataset.supplierName = supplier.name;
        select.appendChild(option);
    });
}

// Load materials for purchase form (ensures cache is filled)
async function loadRawMaterialsForPurchase() {
    try {
        if (!Array.isArray(rawMaterialsCache) || rawMaterialsCache.length === 0) {
            rawMaterialsCache = await window.db.find('rawMaterials', {}, { name: 1 });
        }
        const selects = document.querySelectorAll('.material-select');
        selects.forEach(select => {
            const prev = select.value;
            select.innerHTML = '<option value="">اختر مادة</option>';
            rawMaterialsCache.forEach(material => {
                const option = document.createElement('option');
                option.value = material._id;
                option.textContent = `${material.name} (${material.unit})`;
                select.appendChild(option);
            });
            if (prev) {
                const match = Array.from(select.options).find(o => o.value === prev);
                if (match) select.value = prev;
            }
        });
    } catch (err) {
        console.error('loadRawMaterialsForPurchase error', err);
    }
}

// Helper functions for materials
async function loadMaterialsForBOM() {
    // This will be called when BOM stage selects change
    // Implementation will be added when BOM functionality is fully integrated
}

async function loadBOMForWorkOrders() {
    const select = document.getElementById('work-order-bom');
    select.innerHTML = '<option value="">اختر وصفة إنتاج</option>';
    
    if (bomCache.length === 0) {
        await loadBOMData();
    }
    
    bomCache.filter(bom => bom.isActive).forEach(bom => {
        const option = document.createElement('option');
        option.value = bom._id;
        option.textContent = `${bom.productName} (${bom.outputQuantity} وحدة)`;
        select.appendChild(option);
    });
}

// Form submission handlers
document.addEventListener('DOMContentLoaded', function() {
    // Initialize all manufacturing data when page loads
    initializeManufacturingData();
    
    // Purchase Order Form (single binding)
    const purchaseOrderForm = document.getElementById('purchase-order-form');
    if (purchaseOrderForm && !purchaseOrderForm.__bound) {
        purchaseOrderForm.__bound = true;
        purchaseOrderForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const supplierSelect = document.getElementById('purchase-supplier');
            const supplierId = supplierSelect.value;
            
            if (!supplierId) {
                showToast('الرجاء اختيار مورد', 'error');
                return;
            }

            // Collect purchase items
            const items = [];
            const purchaseItems = document.querySelectorAll('.purchase-item');
            
            for (let item of purchaseItems) {
                const materialSelect = item.querySelector('.material-select');
                const quantityInput = item.querySelector('.quantity-input');
                const unitCostInput = item.querySelector('.unit-cost-input');
                
                if (materialSelect.value && quantityInput.value && unitCostInput.value) {
                    const material = rawMaterialsCache.find(m => m._id === materialSelect.value);
                    if (material) {
                        items.push({
                            materialId: materialSelect.value,
                            materialName: material.name,
                            quantity: parseFloat(quantityInput.value),
                            unitCost: parseFloat(unitCostInput.value)
                        });
                    }
                }
            }

            if (items.length === 0) {
                showToast('الرجاء إضافة مادة واحدة على الأقل', 'error');
                return;
            }

            const totalAmount = items.reduce((sum, item) => sum + (item.quantity * item.unitCost), 0);
            const amountPaid = parseFloat(document.getElementById('purchase-paid').value) || 0;

            try {
                const supplier = suppliersCache.find(s => s._id === supplierId);
                const supplierName = supplier ? supplier.name : '';
                const notes = document.getElementById('purchase-notes').value.trim();

                await window.db.createPurchaseOrder({
                    supplierId,
                    supplierName,
                    items,
                    totalAmount,
                    amountPaid,
                    notes
                });

                showToast('تم تسجيل عملية الشراء بنجاح');
                this.reset();
                const totalEl = document.getElementById('purchase-total');
                if (totalEl) totalEl.textContent = '0 ج.م';
                await loadRawMaterialsData();
                await loadSuppliersData();
                await loadRawMaterialsForPurchase();
            } catch (error) {
                console.error('Error processing purchase order:', error);
                showToast('خطأ في تسجيل عملية الشراء', 'error');
            }
        });
    }

});

// Populate BOM list for Work Order form on load (extra safety alongside index.html updater)
document.addEventListener('DOMContentLoaded', function() {
    try { loadBOMForWorkOrders(); } catch (e) { /* ignore */ }
});

// Utility functions
function updatePurchaseMaterialSelects() {
    const selects = document.querySelectorAll('.material-select');
    selects.forEach(select => {
        const currentValue = select.value;
        select.innerHTML = '<option value="">اختر مادة</option>';
        rawMaterialsCache.forEach(material => {
            const option = document.createElement('option');
            option.value = material._id;
            option.textContent = `${material.name} (${material.unit})`;
            if (option.value === currentValue) option.selected = true;
            select.appendChild(option);
        });
    });
}

// Calculate purchase total
function calculatePurchaseTotal() {
    let total = 0;
    const purchaseItems = document.querySelectorAll('.purchase-item');
    
    purchaseItems.forEach(item => {
        const quantity = parseFloat(item.querySelector('.quantity-input').value) || 0;
        const unitCost = parseFloat(item.querySelector('.unit-cost-input').value) || 0;
        total += quantity * unitCost;
    });
    
    document.getElementById('purchase-total').textContent = formatCurrency(total) + ' ج.م';
}

// Add purchase item button
document.addEventListener('DOMContentLoaded', function() {
    const addItemBtn = document.getElementById('add-purchase-item');
    if (!addItemBtn) return;
    addItemBtn.addEventListener('click', async function() {
        const newItem = document.createElement('div');
        newItem.className = 'purchase-item border p-2 rounded';
        newItem.innerHTML = `
            <div class="grid grid-cols-2 gap-2">
                <select class="material-select w-full p-1 border border-gray-300 rounded text-sm" required>
                    <option value="">اختر مادة</option>
                </select>
                <input type="number" class="quantity-input w-full p-1 border border-gray-300 rounded text-sm" placeholder="الكمية" min="0" step="0.1" required>
            </div>
            <div class="flex gap-2 mt-1">
                <input type="number" class="unit-cost-input flex-1 p-1 border border-gray-300 rounded text-sm" placeholder="سعر الوحدة" min="0" step="0.01" required>
                <button type="button" class="remove-item-btn bg-red-500 text-white px-2 py-1 rounded text-xs hover:bg-red-600">حذف</button>
            </div>
        `;

        const container = document.getElementById('purchase-items');
        if (container) container.appendChild(newItem);
        await loadRawMaterialsForPurchase();

        // Add event listener for remove button
        newItem.querySelector('.remove-item-btn').addEventListener('click', function() {
            newItem.remove();
            calculatePurchaseTotal();
        });

        // Add event listeners for calculation
        newItem.querySelector('.quantity-input').addEventListener('input', calculatePurchaseTotal);
        newItem.querySelector('.unit-cost-input').addEventListener('input', calculatePurchaseTotal);
    });

    // Add calculation event listeners to initial item
    document.addEventListener('input', function(e) {
        if (e.target.classList.contains('quantity-input') || e.target.classList.contains('unit-cost-input')) {
            calculatePurchaseTotal();
        }
    });
});

// Manual stock adjustment for raw materials
async function adjustRawMaterialStock(materialId) {
    try {
        const material = rawMaterialsCache.find(m => m._id === materialId) || await window.db.find('rawMaterials', { _id: materialId });
        const current = Array.isArray(material) ? material[0] : material;
        if (!current) return;

        const deltaStr = prompt(`تعديل كمية "${current.name}" (${current.unit}).
ادخل الفرق (+ للزيادة / - للنقص):`, '0');
        if (deltaStr === null) return; // cancelled
        const delta = parseFloat(deltaStr);
        if (isNaN(delta) || delta === 0) return;

        let unitCost = current.avgCostPerUnit || 0;
        if (delta > 0) {
            const costStr = prompt('سعر التكلفة للوحدة لهذه الزيادة؟ (اختياري، اتركه فارغاً لاستخدام المتوسط الحالي)', unitCost ? String(unitCost) : '');
            if (costStr !== null && costStr !== '') {
                const parsed = parseFloat(costStr);
                if (!isNaN(parsed) && parsed >= 0) unitCost = parsed;
            }
        }

        // Compute new values
        const newQuantity = (current.quantity || 0) + delta;
        if (newQuantity < 0) { alert('لا يمكن أن يصبح المخزون بالسالب'); return; }

        let newTotalValue = current.totalValue || 0;
        if (delta > 0) newTotalValue += delta * unitCost; else newTotalValue += delta * (current.avgCostPerUnit || 0);
        const newAvg = newQuantity > 0 ? (newTotalValue / newQuantity) : 0;

        await window.db.update('rawMaterials', materialId, {
            quantity: newQuantity,
            totalValue: newTotalValue,
            avgCostPerUnit: newAvg
        });

        // Log movement
        await window.db.insert('materialMovements', {
            materialId: materialId,
            materialName: current.name,
            reason: 'تسوية مخزون يدوية',
            quantityChange: delta,
            unitCost: delta > 0 ? unitCost : (current.avgCostPerUnit || 0),
            totalCost: delta * (delta > 0 ? unitCost : (current.avgCostPerUnit || 0)),
            createdAt: new Date()
        });

        // Optional: Record expense for positive adjustments (cash purchase without invoice)
        if (delta > 0 && unitCost > 0) {
            const shouldExpense = confirm('هل تريد تسجيل هذه الزيادة كمصروف (شراء نقدي)؟');
            if (shouldExpense) {
                const amount = delta * unitCost;
                await window.db.addManualTreasuryTransaction({ type: 'expense', description: `تسوية مخزون (زيادة) للمادة ${current.name}`, amount });
            }
        }

        await loadRawMaterialsData();
        await loadRawMaterialsForPurchase();
        showToast('تم تحديث كمية المادة الخام');
    } catch (err) {
        console.error('adjustRawMaterialStock error', err);
        showToast('حدث خطأ أثناء تحديث المخزون', 'error');
    }
}

// Work Orders: create from form
document.addEventListener('DOMContentLoaded', function() {
    const createWOForm = document.getElementById('create-work-order-form');
    if (createWOForm && !createWOForm.__bound) {
        createWOForm.__bound = true;
        // Preview materials when bom/quantity changes
        const preview = async () => {
            const bomId = document.getElementById('work-order-bom').value;
            const qty = parseFloat(document.getElementById('work-order-quantity').value) || 0;
            const previewBox = document.getElementById('work-order-materials-preview');
            const list = document.getElementById('materials-preview-list');
            if (!bomId || qty <= 0) { if (previewBox) previewBox.classList.add('hidden'); return; }
            const bom = bomCache.find(b => b._id === bomId);
            if (!bom) return;
            const factor = qty / bom.outputQuantity;
            const rows = bom.materials.map(m => `<div class="text-sm">- ${m.name}: ${ (m.quantity * factor).toFixed(3) }</div>`).join('');
            if (list) list.innerHTML = rows;
            if (previewBox) previewBox.classList.remove('hidden');
        };
        createWOForm.addEventListener('input', (e) => {
            if (e.target.id === 'work-order-bom' || e.target.id === 'work-order-quantity') preview();
        });
        createWOForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const bomId = document.getElementById('work-order-bom').value;
            const qty = parseFloat(document.getElementById('work-order-quantity').value) || 0;
            const notes = document.getElementById('work-order-notes').value.trim();
            if (!bomId || qty <= 0) { showToast('يرجى اختيار وصفة وإدخال كمية صحيحة', 'error'); return; }
            
            try {
                await createWorkOrder(bomId, qty, notes);
                createWOForm.reset();
                const previewBox = document.getElementById('work-order-materials-preview');
                if (previewBox) previewBox.classList.add('hidden');
                showToast('تم إنشاء أمر التشغيل بنجاح');
            } catch (err) {
                console.error('Create work order form error:', err);
                showToast('خطأ في إنشاء أمر التشغيل', 'error');
            }
        });
    }
});

// Placeholder stubs removed (real implementations exist below)

// --- Add/Edit Suppliers Functions ---
async function addSupplier(formData) {
    try {
        const supplierData = {
            name: formData.name,
            phone: formData.phone || '',
            address: formData.address || '',
            totalDue: 0,
            createdAt: new Date()
        };
        
        await window.db.insert('suppliers', supplierData);
        await loadSuppliersData();
        if (typeof loadSuppliersForPurchase === 'function') {
            await loadSuppliersForPurchase();
        }
        document.getElementById('add-supplier-form').reset();
        showToast('تم إضافة المورد بنجاح');
    } catch (error) {
        console.error('Error adding supplier:', error);
        showToast('خطأ في إضافة المورد', 'error');
    }
}

async function editSupplier(supplierId) {
    const supplier = suppliersCache.find(s => s._id === supplierId);
    if (!supplier) return;
    
    // Fill form with current data
    document.getElementById('supplier-name').value = supplier.name;
    document.getElementById('supplier-phone').value = supplier.phone || '';
    document.getElementById('supplier-address').value = supplier.address || '';
    
    // Change form behavior to edit mode
    const form = document.getElementById('add-supplier-form');
    // Avoid double submit: temporarily remove default handler and set inline onsubmit
    try { form.removeEventListener('submit', handleSupplierSubmit); } catch {}
    form.onsubmit = async (e) => {
        e.preventDefault();
        try {
            await window.db.update('suppliers', supplierId, {
                name: document.getElementById('supplier-name').value,
                phone: document.getElementById('supplier-phone').value,
                address: document.getElementById('supplier-address').value
            });
            await loadSuppliersData();
            form.reset();
            form.onsubmit = null; // clear inline
            // Restore default add handler
            form.addEventListener('submit', handleSupplierSubmit);
            showToast('تم تحديث المورد بنجاح');
        } catch (error) {
            console.error('Error updating supplier:', error);
            showToast('خطأ في تحديث المورد', 'error');
        }
    };
}

async function deleteSupplier(supplierId) {
    if (!confirm('هل أنت متأكد من حذف هذا المورد؟')) return;
    
    try {
        await window.db.remove('suppliers', supplierId);
        await loadSuppliersData();
        showToast('تم حذف المورد بنجاح');
    } catch (error) {
        console.error('Error deleting supplier:', error);
        showToast('خطأ في حذف المورد', 'error');
    }
}

// --- Add/Edit Raw Materials Functions ---
async function addRawMaterial(formData) {
    try {
        const materialData = {
            name: formData.name,
            unit: formData.unit,
            category: formData.category,
            minStock: parseFloat(formData.minStock) || 0,
            quantity: 0,
            totalValue: 0,
            avgCostPerUnit: 0,
            createdAt: new Date()
        };
        
        await window.db.insert('rawMaterials', materialData);
        await loadRawMaterialsData();
        if (typeof loadRawMaterialsForPurchase === 'function') {
            await loadRawMaterialsForPurchase();
        }
        document.getElementById('add-raw-material-form').reset();
        showToast('تم إضافة المادة الخام بنجاح');
    } catch (error) {
        console.error('Error adding raw material:', error);
        showToast('خطأ في إضافة المادة الخام', 'error');
    }
}

async function editRawMaterial(materialId) {
    const material = rawMaterialsCache.find(m => m._id === materialId);
    if (!material) return;
    
    // Fill form with current data
    document.getElementById('material-name').value = material.name;
    document.getElementById('material-unit').value = material.unit;
    document.getElementById('material-category').value = material.category;
    document.getElementById('material-min-stock').value = material.minStock || 0;
    
    // Change form behavior to edit mode
    const form = document.getElementById('add-raw-material-form');
    // Avoid double submit: temporarily remove default handler and set inline onsubmit
    try { form.removeEventListener('submit', handleRawMaterialSubmit); } catch {}
    form.onsubmit = async (e) => {
        e.preventDefault();
        try {
            await window.db.update('rawMaterials', materialId, {
                name: document.getElementById('material-name').value,
                unit: document.getElementById('material-unit').value,
                category: document.getElementById('material-category').value,
                minStock: parseFloat(document.getElementById('material-min-stock').value) || 0
            });
            await loadRawMaterialsData();
            form.reset();
            form.onsubmit = null; // clear inline
            // Restore default add handler
            form.addEventListener('submit', handleRawMaterialSubmit);
            showToast('تم تحديث المادة الخام بنجاح');
        } catch (error) {
            console.error('Error updating raw material:', error);
            showToast('خطأ في تحديث المادة الخام', 'error');
        }
    };
}

async function deleteRawMaterial(materialId) {
    if (!confirm('هل أنت متأكد من حذف هذه المادة الخام؟')) return;
    
    try {
        await window.db.remove('rawMaterials', materialId);
        await loadRawMaterialsData();
        showToast('تم حذف المادة الخام بنجاح');
    } catch (error) {
        console.error('Error deleting raw material:', error);
        showToast('خطأ في حذف المادة الخام', 'error');
    }
}

// --- Event Handlers ---
function handleSupplierSubmit(e) {
    e.preventDefault();
    const formData = {
        name: document.getElementById('supplier-name').value,
        phone: document.getElementById('supplier-phone').value,
        address: document.getElementById('supplier-address').value
    };
    addSupplier(formData);
}

function handleRawMaterialSubmit(e) {
    e.preventDefault();
    const formData = {
        name: document.getElementById('material-name').value,
        unit: document.getElementById('material-unit').value,
        category: document.getElementById('material-category').value,
        minStock: document.getElementById('material-min-stock').value
    };
    addRawMaterial(formData);
}

// Add event listeners when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    // Supplier form
    const supplierForm = document.getElementById('add-supplier-form');
    if (supplierForm) {
        supplierForm.addEventListener('submit', handleSupplierSubmit);
    }
    
    // Raw material form
    const rawMaterialForm = document.getElementById('add-raw-material-form');
    if (rawMaterialForm) {
        rawMaterialForm.addEventListener('submit', handleRawMaterialSubmit);
    }
    
    // BOM form
    const bomForm = document.getElementById('add-bom-form');
    if (bomForm) {
        bomForm.addEventListener('submit', handleBOMSubmit);
    }
    
    // Add BOM material button
    const addBOMMatBtn = document.getElementById('add-bom-material');
    if (addBOMMatBtn) {
        addBOMMatBtn.addEventListener('click', addBOMMaterialRow);
    }
});

// --- BOM (Bill of Materials) Functions ---
async function addBOM(formData) {
    try {
        const bomData = {
            productName: formData.productName,
            outputQuantity: parseInt(formData.outputQuantity),
            materials: formData.materials, // Array of {type, id, name, quantity}
            laborCost: parseFloat(formData.laborCost) || 0,
            overheadCost: parseFloat(formData.overheadCost) || 0,
            notes: formData.notes || '',
            isActive: true,
            createdAt: new Date()
        };
        
        await window.db.insert('bom', bomData);
        await loadBOMData();
        document.getElementById('add-bom-form').reset();
        resetBOMMaterials();
        showToast('تم إضافة وصفة الإنتاج بنجاح');
    } catch (error) {
        console.error('Error adding BOM:', error);
        showToast('خطأ في إضافة وصفة الإنتاج', 'error');
    }
}

function addBOMMaterialRow() {
    const container = document.getElementById('bom-materials');
    const newRow = document.createElement('div');
    newRow.className = 'bom-material border p-2 rounded';
    newRow.innerHTML = `
        <div class="grid grid-cols-3 gap-2">
            <select class="bom-stage-select w-full p-1 border border-gray-300 rounded text-sm" required>
                <option value="">اختر نوع المادة</option>
                <option value="raw">مادة خام</option>
                <option value="wip">إنتاج تحت التشغيل</option>
            </select>
            <select class="bom-material-select w-full p-1 border border-gray-300 rounded text-sm" required>
                <option value="">اختر المادة</option>
            </select>
            <input type="number" class="bom-quantity-input w-full p-1 border border-gray-300 rounded text-sm" placeholder="الكمية" min="0" step="0.1" required>
        </div>
        <button type="button" class="remove-bom-material w-full mt-1 bg-red-500 text-white py-1 px-2 rounded text-xs">حذف</button>
    `;
    
    // Add remove functionality
    newRow.querySelector('.remove-bom-material').addEventListener('click', () => {
        newRow.remove();
    });
    
    // Add change listener to stage select
    const stageSelect = newRow.querySelector('.bom-stage-select');
    stageSelect.addEventListener('change', () => updateBOMMaterialOptions(newRow));
    
    container.appendChild(newRow);
}

async function updateBOMMaterialOptions(row) {
    const stageSelect = row.querySelector('.bom-stage-select');
    const materialSelect = row.querySelector('.bom-material-select');
    const selectedType = stageSelect.value;
    
    materialSelect.innerHTML = '<option value="">اختر المادة</option>';
    
    if (selectedType === 'raw') {
        // Load raw materials
        rawMaterialsCache.forEach(material => {
            const option = document.createElement('option');
            option.value = material._id;
            option.textContent = `${material.name} (${material.unit})`;
            materialSelect.appendChild(option);
        });
    } else if (selectedType === 'wip') {
        // Load WIP inventory
        wipInventoryCache.forEach(item => {
            const option = document.createElement('option');
            option.value = item._id;
            option.textContent = `${item.name} (${item.unit})`;
            materialSelect.appendChild(option);
        });
    }
}

function resetBOMMaterials() {
    const container = document.getElementById('bom-materials');
    // Keep only the first row and reset it
    const rows = container.querySelectorAll('.bom-material');
    for (let i = 1; i < rows.length; i++) {
        rows[i].remove();
    }
    
    // Reset first row
    if (rows.length > 0) {
        const firstRow = rows[0];
        firstRow.querySelector('.bom-stage-select').value = '';
        firstRow.querySelector('.bom-material-select').innerHTML = '<option value="">اختر المادة</option>';
        firstRow.querySelector('.bom-quantity-input').value = '';
    }
}


// --- Work Orders Advanced Functions ---
async function createWorkOrder(bomId, targetQuantity, notes = '') {
    try {
        const bom = bomCache.find(b => b._id === bomId);
        if (!bom) {
            showToast('وصفة الإنتاج غير موجودة', 'error');
            return;
        }
        
        // Calculate required materials based on target quantity
        const scaleFactor = targetQuantity / bom.outputQuantity;
        const requiredMaterials = (bom.materials || []).map(mat => ({
            stage: mat.stage || mat.type, // tolerate existing saved data using `type`
            materialId: mat.id,
            materialName: mat.name,
            requiredQuantity: (mat.quantity || 0) * scaleFactor
        }));
        
        // Check material availability
        let canProduce = true;
        const unavailableMaterials = [];
        
        for (const reqMat of requiredMaterials) {
            let available = 0;
            if (reqMat.stage === 'raw') {
                const material = rawMaterialsCache.find(m => m._id === reqMat.materialId);
                available = material ? material.quantity : 0;
            } else if (reqMat.stage === 'wip') {
                const item = wipInventoryCache.find(i => i._id === reqMat.materialId);
                available = item ? item.quantity : 0;
            }
            
            if (available < reqMat.requiredQuantity) {
                canProduce = false;
                unavailableMaterials.push({
                    name: reqMat.materialName,
                    required: reqMat.requiredQuantity,
                    available: available,
                    shortage: reqMat.requiredQuantity - available
                });
            }
        }
        
        const workOrder = {
            bomId: bomId,
            productName: bom.productName,
            targetQuantity: targetQuantity,
            actualQuantity: 0,
            inputMaterials: requiredMaterials,
            laborCost: (bom.laborCost || 0) * scaleFactor,
            overheadCost: (bom.overheadCost || 0) * scaleFactor,
            totalCost: 0,
            notes: notes,
            status: canProduce ? 'جديد' : 'في انتظار المواد',
            canExecute: canProduce,
            unavailableMaterials: unavailableMaterials,
            createdAt: new Date()
        };
        
    const inserted = await window.db.insert('workOrders', workOrder);
        await loadWorkOrdersData();
        
        if (!canProduce) {
            showToast(`تم إنشاء أمر التشغيل ولكن يتطلب مواد إضافية: ${unavailableMaterials.map(m => m.name).join(', ')}`);
        } else {
            showToast('تم إنشاء أمر التشغيل بنجاح');
        }
        
    return inserted?._id;
    } catch (error) {
        console.error('Error creating work order:', error);
        showToast('خطأ في إنشاء أمر التشغيل', 'error');
    }
}

// Enhanced functions to replace placeholder ones
async function createWorkOrderFromBOM(bomId) {
    const quantity = prompt('كم الكمية المطلوب إنتاجها؟');
    if (quantity && !isNaN(quantity) && parseInt(quantity) > 0) {
        await createWorkOrder(bomId, parseInt(quantity));
    }
}

async function toggleBOMStatus(bomId, newStatus) {
    try {
        await window.db.update('bom', bomId, { isActive: newStatus });
        await loadBOMData();
        showToast(`تم ${newStatus ? 'تفعيل' : 'إلغاء تفعيل'} وصفة الإنتاج`);
    } catch (error) {
        console.error('Error toggling BOM status:', error);
        showToast('خطأ في تغيير حالة وصفة الإنتاج', 'error');
    }
}

// --- Work Order Actions ---
async function executeWorkOrder(workOrderId) {
    try {
        console.log('🔄 تنفيذ أمر التشغيل:', workOrderId);
        
        // Load work order from cache or DB
        let wo = workOrdersCache.find(w => w._id === workOrderId);
        if (!wo) {
            const res = await window.db.find('workOrders', { _id: workOrderId });
            wo = Array.isArray(res) ? res[0] : null;
        }
        if (!wo) { 
            showToast('تعذر العثور على أمر التشغيل', 'error'); 
            return; 
        }

        console.log('📋 بيانات أمر التشغيل:', wo.productName, 'الكمية المستهدفة:', wo.targetQuantity);

        // Simple interactive prompts for outputs
        const stage = (prompt('مرحلة الإخراج؟ اكتب wip أو finished', 'wip') || '').trim().toLowerCase();
        if (stage !== 'wip' && stage !== 'finished') { 
            showToast('مرحلة غير صحيحة. يجب كتابة wip أو finished', 'error'); 
            return; 
        }
        
        const unit = (prompt('الوحدة (مثال: كجم/قطعة/وحدة):', 'وحدة') || 'وحدة').trim();
        const qStr = prompt('الكمية المنتجة فعلياً؟', String(wo.targetQuantity || 0));
        if (qStr === null) return;
        
        const qty = parseFloat(qStr);
        if (!qty || qty <= 0) { 
            showToast('كمية غير صحيحة', 'error'); 
            return; 
        }

        console.log('⚙️ معطيات التنفيذ - المرحلة:', stage, 'الكمية:', qty, 'الوحدة:', unit);

        const outputs = [{ stage, productName: wo.productName, unit, quantity: qty }];
        const result = await window.db.executeWorkOrder(workOrderId, outputs);
        
        if (result && result.success) {
            console.log('✅ تم تنفيذ أمر التشغيل بنجاح');
            showToast('تم تنفيذ أمر التشغيل بنجاح');
        } else {
            console.warn('⚠️ تم التنفيذ بدون تأكيد واضح');
            showToast('تم التنفيذ، لكن لم يتم استلام نتيجة واضحة', 'warning');
        }

        // Refresh all related data
        console.log('🔄 تحديث البيانات...');
        await Promise.all([
            loadRawMaterialsData(),
            loadWIPInventoryData(),
            loadWorkOrdersData()
        ]);
        console.log('✅ تم تحديث البيانات');
        
    } catch (err) {
        console.error('❌ خطأ في تنفيذ أمر التشغيل:', err);
        showToast(err?.message || 'حدث خطأ أثناء تنفيذ أمر التشغيل', 'error');
    }
}

async function viewWorkOrderDetails(workOrderId) {
    let wo = workOrdersCache.find(w => w._id === workOrderId);
    if (!wo) {
        const res = await window.db.find('workOrders', { _id: workOrderId });
        wo = Array.isArray(res) ? res[0] : null;
    }
    if (!wo) { showToast('تعذر العثور على أمر التشغيل', 'error'); return; }

    const lines = [];
    lines.push(`المنتج: ${wo.productName}`);
    lines.push(`الحالة: ${wo.status}`);
    lines.push(`الكمية المستهدفة: ${wo.targetQuantity}`);
    if (Array.isArray(wo.inputMaterials)) {
        lines.push('المواد المطلوبة:');
        for (const m of wo.inputMaterials) {
            lines.push(`- ${m.materialName} (${m.stage}): ${m.requiredQuantity}`);
        }
    }
    if (Array.isArray(wo.unavailableMaterials) && wo.unavailableMaterials.length) {
        lines.push('نواقص المواد:');
        for (const m of wo.unavailableMaterials) {
            lines.push(`- ${m.name}: متاح ${m.available} / مطلوب ${m.required}`);
        }
    }
    alert(lines.join('\n'));
}

async function cancelWorkOrder(workOrderId) {
    if (!confirm('هل تريد إلغاء أمر التشغيل هذا؟')) return;
    try {
        await window.db.update('workOrders', workOrderId, { status: 'ملغي', canceledAt: new Date() });
        await loadWorkOrdersData();
        showToast('تم إلغاء أمر التشغيل');
    } catch (err) {
        console.error('cancelWorkOrder error', err);
        showToast('تعذر إلغاء أمر التشغيل', 'error');
    }
}

// Edit WIP Item
async function editWIPItem(itemId) {
    try {
        let item = wipInventoryCache.find(i => i._id === itemId);
        if (!item) {
            const res = await window.db.find('wipInventory', { _id: itemId });
            item = Array.isArray(res) ? res[0] : null;
        }
        if (!item) { 
            showToast('تعذر العثور على بند الإنتاج تحت التشغيل', 'error'); 
            return; 
        }

        const newQuantity = prompt(`الكمية الحالية: ${item.quantity} ${item.unit}\nأدخل الكمية الجديدة:`, item.quantity);
        if (newQuantity === null) return;
        
        const qty = parseFloat(newQuantity);
        if (isNaN(qty) || qty < 0) {
            showToast('كمية غير صحيحة', 'error');
            return;
        }

        // Update the WIP item
        await window.db.update('wipInventory', itemId, {
            quantity: qty,
            totalValue: qty * (item.avgCostPerUnit || 0),
            updatedAt: new Date()
        });

        await loadWIPInventoryData();
        showToast('تم تحديث بند الإنتاج تحت التشغيل');
    } catch (error) {
        console.error('Edit WIP item error:', error);
        showToast('تعذر تحديث بند الإنتاج تحت التشغيل', 'error');
    }
}

// --- WIP: Move to Finished Products ---
async function moveToFinished(itemId) {
    try {
        // Get WIP item
        let item = wipInventoryCache.find(i => i._id === itemId);
        if (!item) {
            const res = await window.db.find('wipInventory', { _id: itemId });
            item = Array.isArray(res) ? res[0] : null;
        }
        if (!item) { showToast('تعذر العثور على بند الإنتاج تحت التشغيل', 'error'); return; }

        const qStr = prompt(`الكمية المراد نقلها إلى المنتج النهائي من "${item.name}"؟`, String(item.quantity || 0));
        if (qStr === null) return;
        const qty = parseFloat(qStr);
        if (!qty || qty <= 0) { showToast('كمية غير صحيحة', 'error'); return; }
        if (qty > item.quantity) { showToast('الكمية أكبر من المتاح في الإنتاج تحت التشغيل', 'error'); return; }

        // Check if finished product exists
        const prodRes = await window.db.find('products', { name: item.name });
        const product = Array.isArray(prodRes) ? prodRes[0] : null;
        if (!product) {
            alert('لا يوجد منتج نهائي بهذا الاسم. أنشئ المنتج في قسم المنتجات أولاً ثم أعد المحاولة.');
            return;
        }

        // Cost based on WIP avg cost
        const unitCost = item.avgCostPerUnit || 0;
        const totalCost = unitCost * qty;

        // Update WIP inventory quantities/values
        const newWipQty = (item.quantity || 0) - qty;
        const newWipTotal = (item.totalValue || 0) - totalCost;
        const newWipAvg = newWipQty > 0 ? (newWipTotal / newWipQty) : 0;

        await window.db.update('wipInventory', item._id, {
            quantity: newWipQty,
            totalValue: newWipTotal,
            avgCostPerUnit: newWipAvg
        });

        // Increase finished product quantity and log movement
        await window.db.update('products', product._id, { quantity: (product.quantity || 0) + qty });
        await window.db.insert('productMovements', {
            productId: product._id,
            productName: product.name,
            reason: 'تحويل من إنتاج تحت التشغيل',
            quantityChange: qty,
            createdAt: new Date()
        });

        showToast('تم نقل الكمية إلى المنتج النهائي');
        await loadWIPInventoryData();
    } catch (err) {
        console.error('moveToFinished error', err);
        showToast('تعذر نقل الكمية إلى المنتج النهائي', 'error');
    }
}

// --- Edit BOM (load into form and save updates) ---
async function editBOM(bomId) {
    try {
        let bom = bomCache.find(b => b._id === bomId);
        if (!bom) {
            const res = await window.db.find('bom', { _id: bomId });
            bom = Array.isArray(res) ? res[0] : null;
        }
        if (!bom) { showToast('لم يتم العثور على الوصفة', 'error'); return; }

        // Ensure caches are loaded for selects
        if (!rawMaterialsCache.length) await loadRawMaterialsData();
        if (!wipInventoryCache.length) await loadWIPInventoryData();

        // Fill form fields
        document.getElementById('bom-product-name').value = bom.productName || '';
        document.getElementById('bom-output-quantity').value = bom.outputQuantity || '';
        document.getElementById('bom-labor-cost').value = bom.laborCost || 0;
        document.getElementById('bom-overhead-cost').value = bom.overheadCost || 0;
        document.getElementById('bom-notes').value = bom.notes || '';

        // Reset and rebuild materials rows
        const container = document.getElementById('bom-materials');
        container.innerHTML = '';
        for (const mat of (bom.materials || [])) {
            const row = document.createElement('div');
            row.className = 'bom-material border p-2 rounded';
            row.innerHTML = `
                <div class="grid grid-cols-3 gap-2">
                    <select class="bom-stage-select w-full p-1 border border-gray-300 rounded text-sm" required>
                        <option value="">اختر نوع المادة</option>
                        <option value="raw">مادة خام</option>
                        <option value="wip">إنتاج تحت التشغيل</option>
                    </select>
                    <select class="bom-material-select w-full p-1 border border-gray-300 rounded text-sm" required>
                        <option value="">اختر المادة</option>
                    </select>
                    <input type="number" class="bom-quantity-input w-full p-1 border border-gray-300 rounded text-sm" placeholder="الكمية" min="0" step="0.1" required>
                </div>
                <button type="button" class="remove-bom-material w-full mt-1 bg-red-500 text-white py-1 px-2 rounded text-xs">حذف</button>
            `;
            // Bind remove
            row.querySelector('.remove-bom-material').addEventListener('click', () => row.remove());
            container.appendChild(row);

            // Set values
            const stageSel = row.querySelector('.bom-stage-select');
            stageSel.value = mat.stage || mat.type;
            await updateBOMMaterialOptions(row);
            const matSel = row.querySelector('.bom-material-select');
            matSel.value = mat.id; // options use pure id
            row.querySelector('.bom-quantity-input').value = mat.quantity;
            // Update options when stage changes
            stageSel.addEventListener('change', () => updateBOMMaterialOptions(row));
        }

        // Switch submit to update mode
        const form = document.getElementById('add-bom-form');
        const originalSubmit = handleBOMSubmit;
        form.onsubmit = async (e) => {
            e.preventDefault();
            // Reuse collection logic
            const materials = [];
            document.querySelectorAll('.bom-material').forEach(row => {
                let stage = row.querySelector('.bom-stage-select').value;
                let materialId = row.querySelector('.bom-material-select').value;
                const qty = parseFloat(row.querySelector('.bom-quantity-input').value);
                if (stage && materialId && qty > 0) {
                    let name = '';
                    if (stage === 'raw') {
                        const m = rawMaterialsCache.find(x => x._id === materialId); name = m ? m.name : '';
                    } else { const w = wipInventoryCache.find(x => x._id === materialId); name = w ? w.name : '' }
                    materials.push({ stage, id: materialId, name, quantity: qty });
                }
            });
            const updates = {
                productName: document.getElementById('bom-product-name').value,
                outputQuantity: parseFloat(document.getElementById('bom-output-quantity').value) || 0,
                materials,
                laborCost: parseFloat(document.getElementById('bom-labor-cost').value) || 0,
                overheadCost: parseFloat(document.getElementById('bom-overhead-cost').value) || 0,
                notes: document.getElementById('bom-notes').value
            };
            try {
                await window.db.updateBOM(bomId, updates);
                await loadBOMData();
                showToast('تم تحديث الوصفة');
                // Restore
                form.onsubmit = originalSubmit;
                form.reset();
                resetBOMMaterials();
            } catch (err) {
                console.error('editBOM save error', err);
                showToast('تعذر حفظ التعديلات', 'error');
            }
        };
        showToast('وضع التعديل مفعل للوصفة؛ عدّل الحقول ثم اضغط حفظ الوصفة');
    } catch (err) {
        console.error('editBOM error', err);
        showToast('حدث خطأ أثناء فتح الوصفة للتعديل', 'error');
    }
}

// --- Edit Work Order (quantity/notes recalculation) ---
async function editWorkOrder(workOrderId) {
    try {
        let wo = workOrdersCache.find(w => w._id === workOrderId);
        if (!wo) {
            const res = await window.db.find('workOrders', { _id: workOrderId });
            wo = Array.isArray(res) ? res[0] : null;
        }
        if (!wo) { showToast('تعذر العثور على أمر التشغيل', 'error'); return; }
        let bom = wo.bomId ? bomCache.find(b => b._id === wo.bomId) : null;
        if (!bom && wo.bomId) {
            const bres = await window.db.find('bom', { _id: wo.bomId });
            bom = Array.isArray(bres) ? bres[0] : null;
        }
        // Fallback: حاول إيجاد وصفة بالاسم
        if (!bom && wo.productName) {
            const byName = await window.db.find('bom', { productName: wo.productName });
            bom = Array.isArray(byName) ? byName[0] : null;
            if (bom && !wo.bomId) {
                await window.db.update('workOrders', workOrderId, { bomId: bom._id });
            }
        }
        if (!bom) { showToast('لا توجد وصفة مرتبطة لهذا الأمر، يرجى إنشاء وصفة لهذا المنتج أولاً', 'error'); return; }

        const newQtyStr = prompt('الكمية المستهدفة الجديدة؟', String(wo.targetQuantity || 0));
        if (newQtyStr === null) return;
        const newQty = parseFloat(newQtyStr);
        if (!newQty || newQty <= 0) { showToast('قيمة غير صحيحة', 'error'); return; }
        const newNotes = prompt('ملاحظات (اختياري):', wo.notes || '') || '';

        // Recompute input materials and availability
        const scale = newQty / bom.outputQuantity;
        const newInputs = (bom.materials || []).map(m => ({
            stage: m.stage || m.type,
            materialId: m.id,
            materialName: m.name,
            requiredQuantity: (m.quantity || 0) * scale
        }));

        // Ensure caches ready
        if (!rawMaterialsCache.length) await loadRawMaterialsData();
        if (!wipInventoryCache.length) await loadWIPInventoryData();

        let canProduce = true; const unavailable = [];
        for (const m of newInputs) {
            let available = 0;
            if (m.stage === 'raw') {
                const rm = rawMaterialsCache.find(x => x._id === m.materialId); available = rm ? rm.quantity : 0;
            } else { const wi = wipInventoryCache.find(x => x._id === m.materialId); available = wi ? wi.quantity : 0; }
            if (available < m.requiredQuantity) {
                canProduce = false; unavailable.push({ name: m.materialName, required: m.requiredQuantity, available, shortage: m.requiredQuantity - available });
            }
        }

        const updates = {
            targetQuantity: newQty,
            inputMaterials: newInputs,
            laborCost: (bom.laborCost || 0) * scale,
            overheadCost: (bom.overheadCost || 0) * scale,
            notes: newNotes,
            canExecute: canProduce,
            unavailableMaterials: unavailable,
            status: canProduce ? 'جديد' : 'في انتظار المواد'
        };
        await window.db.update('workOrders', workOrderId, updates);
        await loadWorkOrdersData();
        showToast('تم تحديث أمر التشغيل');
    } catch (err) {
        console.error('editWorkOrder error', err);
        showToast('تعذر تعديل أمر التشغيل', 'error');
    }
}

// Delete Work Order (allowed for جديد/في انتظار المواد)
async function deleteWorkOrder(workOrderId) {
    try {
        const wo = workOrdersCache.find(w => w._id === workOrderId);
        if (wo && !['جديد','في انتظار المواد'].includes(wo.status)) {
            showToast('لا يمكن حذف أمر التشغيل في هذه الحالة', 'error');
            return;
        }
        if (!confirm('هل تريد حذف أمر التشغيل نهائياً؟')) return;
        await window.db.remove('workOrders', workOrderId);
        await loadWorkOrdersData();
        showToast('تم حذف أمر التشغيل');
    } catch (err) {
        console.error('deleteWorkOrder error', err);
        showToast('تعذر حذف أمر التشغيل', 'error');
    }
}

// Load work orders data and render
async function loadWorkOrdersData() {
    try {
        workOrdersCache = await window.db.find('workOrders', {}, { createdAt: -1 });
        renderWorkOrdersList();
        console.log('Loaded work orders:', workOrdersCache.length);
    } catch (error) {
        console.error('Error loading work orders data:', error);
        showToast('خطأ في تحميل بيانات أوامر التشغيل', 'error');
    }
}

// Load all necessary data on module initialization
async function initializeManufacturingData() {
    try {
        console.log('🚀 تهيئة بيانات النظام التصنيعي...');
        await Promise.all([
            loadSuppliersData(),
            loadRawMaterialsData(), 
            loadWIPInventoryData(),
            loadBOMData(),
            loadWorkOrdersData()
        ]);
        console.log('✅ تم تحميل جميع البيانات التصنيعية بنجاح');
        showToast('تم تحميل بيانات النظام بنجاح', 'success');
    } catch (error) {
        console.error('❌ خطأ في تهيئة البيانات التصنيعية:', error);
        showToast('خطأ في تحميل البيانات الأولية', 'error');
    }
}