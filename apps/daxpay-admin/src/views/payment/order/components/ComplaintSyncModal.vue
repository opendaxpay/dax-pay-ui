<script lang="ts" setup>
  import { computed, ref, watch } from 'vue';

  import { $t } from '@vben/locales';

  import { ComplaintApi, type ComplaintSyncCandidate } from '#/api/payment/order/complaint.api';
  import { useMessage } from '#/hooks/useMessage';

  import { useOrderLabels } from '../composables/useOrderLabels';

  defineOptions({ name: 'ComplaintSyncModal' });

  const props = defineProps<{
    /** 默认锁定的通道商户号(从通道商户子页打开时带入, 缺省为全量同步) */
    defaultChannelMchNo?: string;
  }>();

  const emit = defineEmits<{ synced: [taskId: string] }>();

  const open = defineModel<boolean>('open', { default: false });

  const { message } = useMessage();
  const { productLabel } = useOrderLabels();

  // 同步范围: all 全部启用通道商户 / one 指定通道商户
  const mode = ref<'all' | 'one'>('all');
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

  // 指定范围但未选通道商户时禁止提交
  const submitDisabled = computed(() => mode.value === 'one' && !selectedCandidate.value);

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
    // 从通道商户子页打开时默认锁定该通道商户, 避免误触发全量同步; 其它入口保持全量范围
    mode.value = props.defaultChannelMchNo ? 'one' : 'all';
    selectedChannelMchNo.value = props.defaultChannelMchNo;
    loadCandidates().catch(() => {
      // 候选加载失败由全局拦截器提示, 不影响全量同步提交
    });
  });

  async function handleSubmit() {
    if (submitDisabled.value) {
      return;
    }
    const candidate = mode.value === 'one' ? selectedCandidate.value : undefined;
    submitting.value = true;
    try {
      const { data } = await ComplaintApi.syncNow(
        candidate ? { mchNo: candidate.mchNo, channelMchNo: candidate.channelMchNo } : undefined,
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
    <!-- 同步范围: 全部启用通道商户 / 指定通道商户 -->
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
