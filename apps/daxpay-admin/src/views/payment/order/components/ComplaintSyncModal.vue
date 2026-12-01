<script lang="ts" setup>
  import { computed, ref, watch } from 'vue';

  import { $t } from '@vben/locales';

  import { ComplaintApi, type ComplaintSyncCandidate } from '#/api/payment/order/complaint.api';
  import { useMessage } from '#/hooks/useMessage';

  import { useOrderLabels } from '../composables/useOrderLabels';

  defineOptions({ name: 'ComplaintSyncModal' });

  const props = defineProps<{
    /**
     * 锁定的同步对象(从通道商户子页打开时带入)
     *
     * 有值时同步范围不可切换, 只同步该通道商户; 缺省为全局入口, 范围可选
     */
    lock?: {
      channelMchName?: string;
      channelMchNo: string;
      mchNo?: string;
    };
  }>();

  const emit = defineEmits<{ synced: [taskId: string] }>();

  const open = defineModel<boolean>('open', { default: false });

  const { message } = useMessage();
  const { productLabel } = useOrderLabels();

  // 同步范围: all 全部启用通道商户 / one 指定通道商户
  const mode = ref<'all' | 'one'>('all');
  // 是否锁定到带入的通道商户(锁定时不展示范围选择)
  const locked = computed(() => !!props.lock?.channelMchNo);
  // 指定范围内的通道商户(提交时同时带出 mchNo)
  const selectedChannelMchNo = ref<string>();
  const candidates = ref<ComplaintSyncCandidate[]>([]);
  const candidateLoading = ref(false);
  const submitting = ref(false);

  // 下拉选项: 通道商户名 (产品名 · 通道商户号), 产品名走本地化字典而非原始编码
  const candidateOptions = computed(() =>
    candidates.value.map((item) => ({
      label: `${item.channelMerchantName || item.channelMchNo} (${productLabel(item.product)} · ${item.channelMchNo})`,
      value: item.channelMchNo,
    })),
  );

  const selectedCandidate = computed(() =>
    candidates.value.find((item) => item.channelMchNo === selectedChannelMchNo.value),
  );

  // 锁定对象的展示名: 通道商户名 (通道商户号), 名称缺失时只显示编号
  const lockedTargetLabel = computed(() => {
    const lock = props.lock;
    return lock?.channelMchName ? `${lock.channelMchName} (${lock.channelMchNo})` : (lock?.channelMchNo ?? '');
  });

  // 本次提交的同步对象: 锁定时为带入的通道商户(不经候选列表), 否则取所选候选; 全量同步为 undefined
  const syncTarget = computed(() => {
    if (locked.value) {
      return { channelMchNo: props.lock?.channelMchNo, mchNo: props.lock?.mchNo };
    }
    return mode.value === 'one' ? selectedCandidate.value : undefined;
  });

  // 指定范围但未选通道商户时禁止提交
  const submitDisabled = computed(() => mode.value === 'one' && !syncTarget.value);

  async function loadCandidates() {
    candidateLoading.value = true;
    try {
      const { data } = await ComplaintApi.syncCandidates();
      candidates.value = data || [];
    } finally {
      candidateLoading.value = false;
    }
  }

  watch(open, (visible) => {
    if (!visible) {
      return;
    }
    // 从通道商户子页打开时锁定该通道商户, 不提供范围选择; 其它入口保持范围可选(默认全量)
    mode.value = locked.value ? 'one' : 'all';
    selectedChannelMchNo.value = undefined;
    // 锁定对象不经候选列表, 无需加载
    if (locked.value) {
      return;
    }
    loadCandidates().catch(() => {
      // 候选加载失败由全局拦截器提示, 不影响全量同步提交
    });
  });

  async function handleSubmit() {
    if (submitDisabled.value) {
      return;
    }
    const target = syncTarget.value;
    submitting.value = true;
    try {
      const { data } = await ComplaintApi.syncNow(
        target ? { channelMchNo: target.channelMchNo, mchNo: target.mchNo } : undefined,
      );
      message.success($t('payment.order.complaint.sync.triggered'));
      open.value = false;
      if (data) {
        emit('synced', String(data));
      }
    } finally {
      submitting.value = false;
    }
  }
</script>

<template>
  <a-modal
    v-model:open="open"
    :title="$t('payment.order.complaint.sync.title')"
    :width="560"
    :confirm-loading="submitting"
    :ok-text="$t('payment.order.complaint.sync.start')"
    :ok-button-props="{ disabled: submitDisabled }"
    :cancel-text="$t('common.cancelText')"
    @ok="handleSubmit"
  >
    <!-- 锁定对象(通道商户子页进入): 只读展示, 不提供范围选择 -->
    <div v-if="locked" class="mb-4">
      <div class="mb-2 text-sm text-muted-foreground">{{ $t('payment.order.field.channelMch') }}</div>
      <div class="text-sm font-medium">{{ lockedTargetLabel }}</div>
    </div>

    <!-- 同步范围: 全部启用通道商户 / 指定通道商户(含下拉, 锁定时整段不渲染) -->
    <template v-else>
      <div class="mb-4">
        <div class="mb-2 text-sm text-muted-foreground">{{ $t('payment.order.complaint.sync.scope') }}</div>
        <a-radio-group v-model:value="mode" button-style="solid">
          <a-radio-button value="all">{{ $t('payment.order.complaint.sync.scopeAll') }}</a-radio-button>
          <a-radio-button value="one">{{ $t('payment.order.complaint.sync.scopeOne') }}</a-radio-button>
        </a-radio-group>
      </div>

      <!-- 指定通道商户时才展示下拉, 数据源为启用中的通道商户 -->
      <div v-if="mode === 'one'" class="mb-4">
        <a-select
          v-model:value="selectedChannelMchNo"
          show-search
          option-filter-prop="label"
          :options="candidateOptions"
          :loading="candidateLoading"
          :placeholder="$t('payment.order.complaint.sync.channelMerchantPlaceholder')"
          class="w-full"
        />
      </div>
    </template>

    <!-- 拉取时间窗由系统固定, 仅展示不可编辑 -->
    <div class="mb-4 rounded-lg bg-muted/40 px-4 py-3">
      <div class="flex items-center gap-2 text-sm">
        <span class="text-muted-foreground">{{ $t('payment.order.complaint.sync.timeRange') }}</span>
        <span class="font-medium">{{ $t('payment.order.complaint.sync.timeRangeFixed') }}</span>
      </div>
      <div class="mt-1 text-xs text-muted-foreground">{{ $t('payment.order.complaint.sync.timeRangeHint') }}</div>
    </div>

    <!-- 异步执行与幂等提示 -->
    <div>
      <a-alert type="info" show-icon :message="$t('payment.order.complaint.sync.notice')" />
    </div>
  </a-modal>
</template>

<style scoped>
  :deep(.ant-alert-message) {
    overflow-wrap: anywhere;
  }
</style>
