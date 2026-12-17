export function createDashboardUseCase({ dashboardSettingsRepo }) {
  return {
    async execute(nowDate = new Date()) {
      const todayIso = nowDate.toISOString().slice(0, 10);
      const activeOrders = await dashboardSettingsRepo.listActiveOrders(todayIso);

      const activeOrdersByStatus = {
        IN_PROGRESS: [],
        WAITING_PART: [],
        READY: [],
        QUOTE: []
      };

      let overdueCount = 0;

      for (const order of activeOrders) {
        if (activeOrdersByStatus[order.status]) {
          activeOrdersByStatus[order.status].push(order);
        }
        if (order.isOverdue) {
          overdueCount += 1;
        }
      }

      const lowStockParts = await dashboardSettingsRepo.listLowStockParts();
      const settings = await dashboardSettingsRepo.getSettings();

      return {
        workshopName: settings.workshopName,
        activeOrdersByStatus,
        activeOrdersCount: activeOrders.length,
        overdueCount,
        lowStockParts,
        lowStockCount: lowStockParts.length,
        autoBackupActive: true
      };
    }
  };
}