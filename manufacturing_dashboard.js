// تحديث إحصائيات التصنيع في الصفحة الرئيسية
// Manufacturing Statistics Update

// إضافة هذه الإحصائيات الجديدة للوحة الرئيسية
async function updateManufacturingStats() {
    try {
        // تحميل بيانات التصنيع
        const rawMaterials = await window.db.find('rawMaterials', {});
        const wipInventory = await window.db.find('wipInventory', {});
        const suppliers = await window.db.find('suppliers', {});
        const workOrders = await window.db.find('workOrders', {});

        // حساب إجمالي قيمة المواد الخام
        const totalRawMaterialsValue = rawMaterials.reduce((sum, material) => sum + (material.totalValue || 0), 0);
        
        // حساب إجمالي قيمة الإنتاج تحت التشغيل
        const totalWIPValue = wipInventory.reduce((sum, item) => sum + (item.totalValue || 0), 0);
        
        // حساب إجمالي المستحق للموردين
        const totalSuppliersDebt = suppliers.reduce((sum, supplier) => sum + (supplier.totalDue || 0), 0);
        
        // حساب عدد أوامر التشغيل النشطة
        const activeWorkOrders = workOrders.filter(wo => wo.status === 'جديد' || wo.status === 'قيد التنفيذ').length;
        
        // تحديث الإحصائيات في الواجهة
        updateManufacturingStatsUI({
            totalRawMaterialsValue,
            totalWIPValue,
            totalSuppliersDebt,
            activeWorkOrders
        });
        
    } catch (error) {
        console.error('Error updating manufacturing stats:', error);
    }
}

function updateManufacturingStatsUI(stats) {
    // تحديث إحصائيات التصنيع في الواجهة الرئيسية
    const rawMaterialsValueEl = document.getElementById('stat-raw-materials-value');
    const wipValueEl = document.getElementById('stat-wip-value');
    const suppliersDueEl = document.getElementById('stat-suppliers-due');
    const activeWorkOrdersEl = document.getElementById('stat-active-work-orders');

    if (rawMaterialsValueEl) rawMaterialsValueEl.textContent = formatCurrency(stats.totalRawMaterialsValue) + ' ج.م';
    if (wipValueEl) wipValueEl.textContent = formatCurrency(stats.totalWIPValue) + ' ج.م';
    if (suppliersDueEl) suppliersDueEl.textContent = formatCurrency(stats.totalSuppliersDebt) + ' ج.م';
    if (activeWorkOrdersEl) activeWorkOrdersEl.textContent = stats.activeWorkOrders.toString();
}

// إضافة رسم بياني جديد لكفاءة الإنتاج
async function createManufacturingCharts() {
    try {
        // رسم بياني للمواد الخام حسب الفئة
        const rawMaterials = await window.db.find('rawMaterials', {});
        const categoryValues = {};
        
        rawMaterials.forEach(material => {
            const category = material.category || 'أخرى';
            categoryValues[category] = (categoryValues[category] || 0) + (material.totalValue || 0);
        });
        
        // إضافة الرسم البياني للواجهة
        addRawMaterialsCategoryChart(categoryValues);
        
        // رسم بياني لأوامر التشغيل حسب الحالة
        const workOrders = await window.db.find('workOrders', {});
        const statusCounts = {
            'جديد': 0,
            'قيد التنفيذ': 0,
            'مكتمل': 0,
            'ملغي': 0
        };
        
        workOrders.forEach(wo => {
            statusCounts[wo.status] = (statusCounts[wo.status] || 0) + 1;
        });
        
        addWorkOrdersStatusChart(statusCounts);
        
    } catch (error) {
        console.error('Error creating manufacturing charts:', error);
    }
}

function addRawMaterialsCategoryChart(categoryValues) {
    // البحث عن حاوية الرسوم البيانية
    const chartsContainer = document.querySelector('.grid.grid-cols-1.lg\\:grid-cols-2');
    
    if (chartsContainer && Object.keys(categoryValues).length > 0) {
        const chartHTML = `
            <div class="bg-white p-4 rounded-lg shadow-md">
                <h3 class="font-semibold text-center mb-2">قيمة المواد الخام حسب الفئة</h3>
                <canvas id="raw-materials-chart"></canvas>
            </div>
        `;
        
        chartsContainer.innerHTML += chartHTML;
        
        // إنشاء الرسم البياني
        const ctx = document.getElementById('raw-materials-chart').getContext('2d');
        new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: Object.keys(categoryValues),
                datasets: [{
                    data: Object.values(categoryValues),
                    backgroundColor: [
                        '#F59E0B', // صوف خام - أصفر
                        '#EF4444', // أصباغ - أحمر  
                        '#8B5CF6', // كيماويات - بنفسجي
                        '#10B981', // مواد مساعدة - أخضر
                        '#6B7280'  // أخرى - رمادي
                    ],
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: 'bottom'
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return context.label + ': ' + formatCurrency(context.raw) + ' ج.م';
                            }
                        }
                    }
                }
            }
        });
    }
}

function addWorkOrdersStatusChart(statusCounts) {
    const chartsContainer = document.querySelector('.grid.grid-cols-1.lg\\:grid-cols-2');
    
    if (chartsContainer && Object.values(statusCounts).some(count => count > 0)) {
        const chartHTML = `
            <div class="bg-white p-4 rounded-lg shadow-md">
                <h3 class="font-semibold text-center mb-2">أوامر التشغيل حسب الحالة</h3>
                <canvas id="work-orders-status-chart"></canvas>
            </div>
        `;
        
        chartsContainer.innerHTML += chartHTML;
        
        // إنشاء الرسم البياني
        const ctx = document.getElementById('work-orders-status-chart').getContext('2d');
        new Chart(ctx, {
            type: 'bar',
            data: {
                labels: Object.keys(statusCounts),
                datasets: [{
                    label: 'عدد الأوامر',
                    data: Object.values(statusCounts),
                    backgroundColor: [
                        '#3B82F6', // جديد - أزرق
                        '#F59E0B', // قيد التنفيذ - أصفر
                        '#10B981', // مكتمل - أخضر
                        '#EF4444'  // ملغي - أحمر
                    ],
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            stepSize: 1
                        }
                    }
                }
            }
        });
    }
}

// دمج مع نظام تحديث البيانات الحالي
// إضافة هذه الوظيفة لل loadAllData الموجودة
async function loadAllManufacturingData() {
    await updateManufacturingStats();
    await createManufacturingCharts();
}

// تأكد من تشغيل هذه الوظائف عند تحميل الصفحة
document.addEventListener('DOMContentLoaded', function() {
    // إضافة تحديث إحصائيات التصنيع للتحديث العام
    const originalLoadAllData = window.loadAllData;
    window.loadAllData = async function() {
        if (originalLoadAllData) {
            await originalLoadAllData();
        }
        await loadAllManufacturingData();
    };
});