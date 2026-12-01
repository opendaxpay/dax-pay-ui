<script lang="ts" setup>
  import type { ComplaintSyncRecord, ComplaintSyncTask } from '#/api/payment/order/complaint.api';

  import { computed, onUnmounted, ref, watch } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';

  import { ComplaintApi } from '#/api/payment/order/complaint.api';
  import { useMessage } from '#/hooks/useMessage';

  import { useOrderLabels } from '../composables/useOrderLabels';

  defineOptions({ name: 'ComplaintSyncRecordDrawer' });

  const props = defineProps<{
    /** 指定轮次时打开抽屉直接进入该轮明细(通道商户页触发同步后跳转定位) */
    initialTaskId?: string;
  }>();

  const open = defineModel<boolean>('open', { default: false });

  const { confirm, message } = useMessage();
  // 支付通道/产品展示名(编码 → 10 语种名称, 缺失映射回退原编码)
  const { channelLabel, productLabel } = useOrderLabels();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(90);

  // 轮次列表视图 / 单轮明细视图(抽屉内切换, 不嵌套抽屉)
  const view = ref<'detail' | 'list'>('list');

  // 轮次列表
  const loading = ref(false);
  const tasks = ref<ComplaintSyncTask[]>([]);
  const pageConfig = ref({ currentPage: 1, pageSize: 10, total: 0 });
  // 轮次筛选(触发方式/状态, 空串表示全部)
  const taskFilter = ref<{ status?: string; triggerType?: string }>({});
  const triggerOptions = computed(() => [
    { label: $t('payment.order.complaint.sync.record.filterAll'), value: '' },
    { label: $t('payment.order.complaint.sync.record.triggerAuto'), value: 'auto' },
    { label: $t('payment.order.complaint.sync.record.triggerDeep'), value: 'auto_deep' },
    { label: $t('payment.order.complaint.sync.record.triggerManual'), value: 'manual' },
    { label: $t('payment.order.complaint.sync.record.triggerCallback'), value: 'callback' },
  ]);
  const statusOptions = computed(() => [
    { label: $t('payment.order.complaint.sync.record.filterAll'), value: '' },
    { label: $t('payment.order.complaint.sync.status.running'), value: 'running' },
    { label: $t('payment.order.complaint.sync.status.success'), value: 'success' },
    { label: $t('payment.order.complaint.sync.status.partial'), value: 'partial' },
    { label: $t('payment.order.complaint.sync.status.failed'), value: 'failed' },
    { label: $t('payment.order.complaint.sync.status.skipped'), value: 'skipped' },
  ]);

  // 当前轮次明细
  const currentTask = ref<ComplaintSyncTask>();
  const records = ref<ComplaintSyncRecord[]>([]);
  const recordLoading = ref(false);
  // 重试按行 loading(key=明细ID)
  const retryLoadingMap = ref<Record<string, boolean>>({});

  // 轮询定时器: 存在执行中的轮次时每 3 秒静默刷新
  let timer: ReturnType<typeof setInterval> | undefined;

  const hasRunning = computed(() => tasks.value.some((task) => task.status === 'running'));

  // 轮次状态 tag 颜色
  function statusColor(status?: string): string {
    if (status === 'success') return 'success';
    if (status === 'partial') return 'warning';
    if (status === 'failed') return 'error';
    if (status === 'running') return 'processing';
    return 'default';
  }

  function statusLabel(status?: string): string {
    if (status === 'running') return $t('payment.order.complaint.sync.status.running');
    if (status === 'success') return $t('payment.order.complaint.sync.status.success');
    if (status === 'partial') return $t('payment.order.complaint.sync.status.partial');
    if (status === 'failed') return $t('payment.order.complaint.sync.status.failed');
    if (status === 'skipped') return $t('payment.order.complaint.sync.status.skipped');
    return status || '-';
  }

  function triggerLabel(triggerType?: string): string {
    if (triggerType === 'auto') return $t('payment.order.complaint.sync.record.triggerAuto');
    if (triggerType === 'auto_deep') return $t('payment.order.complaint.sync.record.triggerDeep');
    if (triggerType === 'manual') return $t('payment.order.complaint.sync.record.triggerManual');
    if (triggerType === 'callback') return $t('payment.order.complaint.sync.record.triggerCallback');
    return triggerType || '-';
  }

  // 耗时统一按秒展示(保留一位小数), 执行中/跳过显示占位
  function costText(costMs?: number, status?: string): string {
    if (status === 'running') return '—';
    if (status === 'skipped') return '-';
    if (costMs === undefined || costMs === null) return '-';
    return `${(costMs / 1000).toFixed(1)}s`;
  }

  // 通道商户号缩写(保留后 8 位, 完整号放 tooltip)
  function briefChannelMchNo(channelMchNo?: string): string {
    if (!channelMchNo) return '-';
    return channelMchNo.length > 10 ? `…${channelMchNo.slice(-8)}` : channelMchNo;
  }

  // 同步范围主文案: 全量 / 通道商户名称(名称缺失或商户已删除时回退号尾)
  function scopeName(task?: ComplaintSyncTask): string {
    if (!task) return '-';
    if (!task.mchNo && !task.channelMchNo) return $t('payment.order.complaint.sync.scopeAll');
    return task.channelMerchantName || briefChannelMchNo(task.channelMchNo);
  }

  // 同步范围副文案: 产品本地化名 + 通道商户号缩写
  function scopeSubText(task?: ComplaintSyncTask): string {
    if (!task || (!task.mchNo && !task.channelMchNo)) return '';
    const parts: string[] = [];
    if (task.product) parts.push(productLabel(task.product));
    if (task.channelMchNo) parts.push(briefChannelMchNo(task.channelMchNo));
    return parts.join(' · ');
  }

  // 商户列: 成功/失败/跳过三段计数(跳过也展示, 避免把 22 个商户误解为 3 个)
  function mchCountText(task?: ComplaintSyncTask): string {
    if (!task) return '—';
    if (task.status === 'running') return '—';
    const success = $t('payment.order.complaint.sync.status.success');
    const failed = $t('payment.order.complaint.sync.status.failed');
    const skipped = $t('payment.order.complaint.sync.status.skipped');
    if (task.status === 'skipped') {
      return `${skipped} ${task.skipCount ?? 0}`;
    }
    return `${success} ${task.successCount ?? 0} · ${failed} ${task.failCount ?? 0} · ${skipped} ${task.skipCount ?? 0}`;
  }

  // 明细列表: 跳过记录(通道未接入投诉能力等)默认可见, 可勾选隐藏
  const hideSkipped = ref(false);
  const skippedRecordCount = computed(() => records.value.filter((record) => record.status === 'skipped').length);
  const visibleRecords = computed(() =>
    hideSkipped.value ? records.value.filter((record) => record.status !== 'skipped') : records.value,
  );

  // 筛选变化后回到第一页重新查询(轮次状态可能在途, 重新评估轮询)
  function handleFilterChange() {
    pageConfig.value.currentPage = 1;
    refreshTasks().then(() => {
      syncPolling();
    });
  }

  async function refreshTasks() {
    loading.value = true;
    try {
      const { data } = await ComplaintApi.syncTaskPage({
        current: pageConfig.value.currentPage,
        size: pageConfig.value.pageSize,
        status: taskFilter.value.status || undefined,
        triggerType: taskFilter.value.triggerType || undefined,
      });
      tasks.value = data?.records || [];
      pageConfig.value.total = Number(data?.total || 0);
      // 明细视图同步刷新顶部摘要(轮次可能刚结束)
      if (view.value === 'detail' && currentTask.value) {
        const hit = tasks.value.find((task) => task.id === currentTask.value?.id);
        if (hit) {
          currentTask.value = hit;
        }
      }
    } finally {
      loading.value = false;
    }
  }

  async function refreshRecords() {
    if (!currentTask.value) {
      return;
    }
    recordLoading.value = true;
    try {
      const { data } = await ComplaintApi.syncRecordList(currentTask.value.id);
      records.value = data || [];
    } finally {
      recordLoading.value = false;
    }
  }

  // 轮询期间静默刷新(不显示 loading, 失败保持静默由全局拦截器提示)
  async function silentRefresh() {
    const { data } = await ComplaintApi.syncTaskPage({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      status: taskFilter.value.status || undefined,
      triggerType: taskFilter.value.triggerType || undefined,
    });
    tasks.value = data?.records || [];
    pageConfig.value.total = Number(data?.total || 0);
    if (view.value === 'detail' && currentTask.value) {
      const hit = tasks.value.find((task) => task.id === currentTask.value?.id);
      if (hit) {
        currentTask.value = hit;
      }
      const recordRes = await ComplaintApi.syncRecordList(currentTask.value.id);
      records.value = recordRes.data || [];
    }
  }

  function stopPolling() {
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  // 抽屉打开且当前页存在执行中轮次时才轮询
  function syncPolling() {
    stopPolling();
    if (!open.value || !hasRunning.value) {
      return;
    }
    timer = setInterval(() => {
      silentRefresh()
        .then(() => {
          // 当前页已无执行中轮次时停止轮询
          if (!hasRunning.value) {
            stopPolling();
          }
        })
        .catch(() => {
          // 轮询失败不打断界面, 下一轮继续尝试
        });
    }, 3000);
  }

  async function openTaskDetail(taskId: string) {
    const { data } = await ComplaintApi.getSyncTask(taskId);
    if (!data) {
      return;
    }
    currentTask.value = data;
    view.value = 'detail';
    await refreshRecords();
  }

  async function handleOpen(taskId?: string) {
    view.value = 'list';
    pageConfig.value.currentPage = 1;
    taskFilter.value = {};
    tasks.value = [];
    currentTask.value = undefined;
    records.value = [];
    hideSkipped.value = false;
    await refreshTasks().catch(() => {
      // 列表加载失败由全局拦截器提示, 不阻塞抽屉打开
    });
    // 从通道商户页触发同步后带轮次ID进入, 直接定位到该轮明细
    if (taskId) {
      await openTaskDetail(taskId).catch(() => {
        // 轮次详情加载失败时停留在轮次列表
      });
    }
    syncPolling();
  }

  function handleDetail(row: ComplaintSyncTask) {
    currentTask.value = row;
    view.value = 'detail';
    records.value = [];
    hideSkipped.value = false;
    refreshRecords().then(() => {
      syncPolling();
    });
  }

  function handleBack() {
    view.value = 'list';
    currentTask.value = undefined;
    records.value = [];
    refreshTasks().then(() => {
      syncPolling();
    });
  }

  function handlePageChange({ currentPage, pageSize }: { currentPage: number; pageSize: number }) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    refreshTasks().then(() => {
      syncPolling();
    });
  }

  // 失败明细重试: 仅重新同步该通道商户近 7 天数据, 提交后回轮次列表等待新轮次
  function handleRetry(row: ComplaintSyncRecord) {
    confirm({
      content: $t('payment.order.complaint.sync.record.retryConfirm'),
      onOk: async () => {
        retryLoadingMap.value[row.id] = true;
        try {
          await ComplaintApi.retrySyncRecord(row.id);
          message.success($t('payment.order.complaint.sync.retryTriggered'));
          handleBack();
        } finally {
          retryLoadingMap.value[row.id] = false;
        }
      },
    });
  }

  // 打开抽屉或换轮次ID时(连续触发同步)重新加载; 两者同一 tick 变更时只触发一次
  watch([open, () => props.initialTaskId], ([visible, taskId]) => {
    if (!visible) {
      stopPolling();
      return;
    }
    handleOpen(taskId);
  });

  onUnmounted(() => {
    stopPolling();
  });
</script>

<template>
  <a-drawer
    v-model:open="open"
    :title="$t('payment.order.complaint.sync.record.title')"
    :default-size="1080"
    destroy-on-hidden
  >
    <!-- 轮次列表视图 -->
    <template v-if="view === 'list'">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="text-xs text-muted-foreground">
          {{ $t('payment.order.complaint.sync.record.tip') }}
        </div>
        <!-- 轮次筛选: 触发方式 / 状态 -->
        <div class="flex items-center gap-2">
          <a-select
            v-model:value="taskFilter.triggerType"
            :options="triggerOptions"
            class="w-[150px]"
            @change="handleFilterChange"
          />
          <a-select
            v-model:value="taskFilter.status"
            :options="statusOptions"
            class="w-[130px]"
            @change="handleFilterChange"
          />
        </div>
      </div>
      <vxe-table :data="tasks" :loading="loading" :row-config="{ keyField: 'id' }">
        <vxe-column
          field="triggerType"
          :title="$t('payment.order.complaint.sync.record.triggerType')"
          :min-width="100"
          align="center"
        >
          <template #default="{ row }">
            <a-tag :color="row.triggerType === 'manual' ? 'processing' : 'default'">
              {{ triggerLabel(row.triggerType) }}
            </a-tag>
          </template>
        </vxe-column>
        <vxe-column
          field="operator"
          :title="$t('payment.order.complaint.sync.record.operator')"
          :min-width="110"
          show-overflow
        >
          <template #default="{ row }">{{ row.operator || '-' }}</template>
        </vxe-column>
        <vxe-column
          field="scope"
          :title="$t('payment.order.complaint.sync.record.scope')"
          :min-width="200"
          :show-overflow="false"
        >
          <template #default="{ row }">
            <!-- 主行商户名称(名称缺失回退号尾), 副行产品名 + 号尾, 完整号放 tooltip -->
            <div :title="row.channelMchNo || ''">{{ scopeName(row) }}</div>
            <div v-if="scopeSubText(row)" class="text-xs text-muted-foreground" :title="row.channelMchNo || ''">
              {{ scopeSubText(row) }}
            </div>
          </template>
        </vxe-column>
        <vxe-column
          field="startTime"
          :title="$t('payment.order.complaint.sync.record.startTime')"
          :min-width="160"
          formatter="formatDateTime"
        />
        <vxe-column
          field="costMs"
          :title="$t('payment.order.complaint.sync.record.cost')"
          :min-width="90"
          align="center"
        >
          <template #default="{ row }">{{ costText(row.costMs, row.status) }}</template>
        </vxe-column>
        <vxe-column
          field="status"
          :title="$t('payment.order.complaint.sync.record.status')"
          :min-width="110"
          align="center"
        >
          <template #default="{ row }">
            <a-tag :color="statusColor(row.status)">{{ statusLabel(row.status) }}</a-tag>
          </template>
        </vxe-column>
        <vxe-column
          field="successCount"
          :title="$t('payment.order.complaint.sync.record.mchCount')"
          :min-width="190"
          align="center"
        >
          <template #default="{ row }">
            <span class="text-xs">{{ mchCountText(row) }}</span>
          </template>
        </vxe-column>
        <vxe-column
          field="fetchedCount"
          :title="$t('payment.order.complaint.sync.record.fetched')"
          :min-width="80"
          align="center"
        />
        <vxe-column
          field="savedCount"
          :title="$t('payment.order.complaint.sync.record.saved')"
          :min-width="80"
          align="center"
        />
        <vxe-column
          field="errorMsg"
          :title="$t('payment.order.complaint.sync.record.remark')"
          :min-width="180"
          show-overflow
        >
          <template #default="{ row }">
            <span v-if="row.errorMsg" class="text-muted-foreground">{{ row.errorMsg }}</span>
            <span v-else>-</span>
          </template>
        </vxe-column>
        <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
          <template #default="{ row }">
            <span v-if="row.status === 'running'">—</span>
            <a-button v-else type="link" size="small" @click="handleDetail(row)">
              {{ $t('payment.order.complaint.sync.record.detail') }}
            </a-button>
          </template>
        </vxe-column>
      </vxe-table>
      <vxe-pager
        size="medium"
        :loading="loading"
        :current-page="pageConfig.currentPage"
        :page-size="pageConfig.pageSize"
        :total="pageConfig.total"
        @page-change="handlePageChange"
      />
    </template>

    <!-- 单轮明细视图 -->
    <template v-else>
      <div class="mb-3">
        <a href="javascript:" class="vben-link" @click="handleBack">
          ‹ {{ $t('payment.order.complaint.sync.record.back') }}
        </a>
      </div>
      <!-- 当前轮次摘要 -->
      <div class="mb-4 rounded-lg bg-muted/40 px-4 py-3 text-sm">
        <div class="grid grid-cols-2 gap-x-6 gap-y-2">
          <div class="flex min-w-0 gap-2">
            <span class="shrink-0 text-muted-foreground">
              {{ $t('payment.order.complaint.sync.record.triggerType') }}
            </span>
            <span class="min-w-0 break-all">
              {{ triggerLabel(currentTask?.triggerType) }}
              <template v-if="currentTask?.operator"> · {{ currentTask.operator }}</template>
            </span>
          </div>
          <div class="flex min-w-0 gap-2">
            <span class="shrink-0 text-muted-foreground">{{ $t('payment.order.complaint.sync.record.scope') }}</span>
            <span class="min-w-0 break-all">
              {{ scopeName(currentTask) }}
              <template v-if="scopeSubText(currentTask)"> · {{ scopeSubText(currentTask) }}</template>
            </span>
          </div>
          <!-- 回调单笔任务: 展示本次定向回查的通道投诉单号 -->
          <div v-if="currentTask?.channelComplaintId" class="flex min-w-0 gap-2">
            <span class="shrink-0 text-muted-foreground">
              {{ $t('payment.order.complaint.field.channelComplaintId') }}
            </span>
            <span class="min-w-0 break-all">{{ currentTask.channelComplaintId }}</span>
          </div>
          <div class="flex min-w-0 gap-2">
            <span class="shrink-0 text-muted-foreground">
              {{ $t('payment.order.complaint.sync.record.startTime') }}
            </span>
            <span class="min-w-0">{{ formatDateTime(currentTask?.startTime) || '-' }}</span>
          </div>
          <div class="flex min-w-0 gap-2">
            <span class="shrink-0 text-muted-foreground">{{ $t('payment.order.complaint.sync.record.window') }}</span>
            <span class="min-w-0 break-all">
              {{ formatDateTime(currentTask?.windowStart) || '-' }} ~
              {{ formatDateTime(currentTask?.windowEnd) || '-' }}
            </span>
          </div>
          <div class="flex min-w-0 gap-2">
            <span class="shrink-0 text-muted-foreground">{{ $t('payment.order.complaint.sync.record.cost') }}</span>
            <span class="min-w-0">{{ costText(currentTask?.costMs, currentTask?.status) }}</span>
          </div>
          <div class="flex min-w-0 items-center gap-2">
            <span class="shrink-0 text-muted-foreground">{{ $t('payment.order.complaint.sync.record.result') }}</span>
            <a-tag :color="statusColor(currentTask?.status)">{{ statusLabel(currentTask?.status) }}</a-tag>
            <span>{{ mchCountText(currentTask) }}</span>
          </div>
        </div>
      </div>
      <!-- 明细筛选: 历史轮次含大量「通道未接入投诉能力」跳过记录, 可一键隐藏 -->
      <div class="mb-2">
        <a-checkbox v-model:checked="hideSkipped">
          {{ $t('payment.order.complaint.sync.record.hideSkipped') }}
        </a-checkbox>
        <span v-if="hideSkipped && skippedRecordCount > 0" class="ml-2 text-xs text-muted-foreground">
          {{ $t('payment.order.complaint.sync.status.skipped') }} {{ skippedRecordCount }}
        </span>
      </div>
      <vxe-table :data="visibleRecords" :loading="recordLoading" :row-config="{ keyField: 'id' }">
        <vxe-column field="channel" :title="$t('payment.order.field.channel')" :min-width="90">
          <template #default="{ row }">{{ channelLabel(row.channel) }}</template>
        </vxe-column>
        <vxe-column
          field="product"
          :title="$t('payment.merchant.channelMerchant.product')"
          :min-width="110"
          show-overflow
        >
          <template #default="{ row }">{{ productLabel(row.product) }}</template>
        </vxe-column>
        <vxe-column field="mchNo" :title="$t('payment.order.field.mchNo')" :min-width="130" show-overflow />
        <vxe-column
          field="channelMchNo"
          :title="$t('payment.order.field.channelMchNo')"
          :min-width="190"
          :show-overflow="false"
        >
          <template #default="{ row }">
            <div :title="row.channelMchNo">{{ row.channelMerchantName || briefChannelMchNo(row.channelMchNo) }}</div>
            <div v-if="row.channelMerchantName" class="text-xs text-muted-foreground">
              {{ row.channelMchNo }}
            </div>
          </template>
        </vxe-column>
        <vxe-column
          field="status"
          :title="$t('payment.order.complaint.sync.record.status')"
          :min-width="90"
          align="center"
        >
          <template #default="{ row }">
            <a-tag :color="statusColor(row.status)">{{ statusLabel(row.status) }}</a-tag>
          </template>
        </vxe-column>
        <vxe-column
          field="fetchedCount"
          :title="$t('payment.order.complaint.sync.record.fetched')"
          :min-width="70"
          align="center"
        />
        <vxe-column
          field="savedCount"
          :title="$t('payment.order.complaint.sync.record.saved')"
          :min-width="70"
          align="center"
        />
        <vxe-column
          field="costMs"
          :title="$t('payment.order.complaint.sync.record.cost')"
          :min-width="80"
          align="center"
        >
          <template #default="{ row }">{{ costText(row.costMs, row.status) }}</template>
        </vxe-column>
        <vxe-column
          field="errorMsg"
          :title="$t('payment.order.complaint.sync.record.failReason')"
          :min-width="180"
          show-overflow
        >
          <template #default="{ row }">
            <!-- 跳过行的原因固定为「通道未接入投诉能力」, 与状态标签重复, 统一显示占位 -->
            <span :class="row.status === 'failed' ? 'text-red-500' : ''">
              {{ row.status === 'skipped' ? '-' : row.errorMsg || '-' }}
            </span>
          </template>
        </vxe-column>
        <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
          <template #default="{ row }">
            <a-button
              v-if="row.status === 'failed'"
              type="link"
              size="small"
              :loading="!!retryLoadingMap[row.id]"
              @click="handleRetry(row)"
            >
              {{ $t('payment.order.complaint.sync.record.retry') }}
            </a-button>
            <span v-else>-</span>
          </template>
        </vxe-column>
        <!-- 明细空态 -->
        <template #empty>
          <div class="py-6 text-center text-muted-foreground">
            {{ $t('payment.order.complaint.sync.record.empty') }}
          </div>
        </template>
      </vxe-table>
    </template>
  </a-drawer>
</template>

<style scoped></style>
