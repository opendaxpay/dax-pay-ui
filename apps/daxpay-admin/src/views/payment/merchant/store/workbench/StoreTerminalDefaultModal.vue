<script lang="ts" setup>
  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { type TerminalOptionItem, TerminalSelect } from '@daxpay/ui-biz/components/terminal-select';

  import {
    TerminalDeviceApi,
    type TerminalDeviceResult,
    terminalOptionLoader,
  } from '#/api/payment/device/terminal.api';
  import { useMessage } from '#/hooks/useMessage';

  /**
   * 门店默认终端设置弹窗(门店详情工作台「默认设置」组)
   *
   * 与本店默认支付应用同款形态: 下拉选择 + 允许清空(留空=清除默认标记, 等价取消默认)。
   * 默认终端同门店唯一由后端 set-default 先清后设保证; 停用终端也可设为默认(选项标注),
   * 但收银回落只认启用的默认终端。
   */
  defineOptions({ name: 'StoreTerminalDefaultModal' });

  const emit = defineEmits(['ok']);

  const { message } = useMessage();

  const visible = ref(false);
  const loading = ref(false);
  const confirmLoading = ref(false);

  const mchNo = ref('');
  const storeNo = ref('');
  const storeName = ref('');
  // 空(undefined, 下拉清空) = 清除本店默认终端标记
  const selectedId = ref<string | undefined>();
  const terminals = ref<TerminalDeviceResult[]>([]);

  /** 本店当前默认终端(含停用, 用于取消默认与 id 口径回显) */
  const currentDefault = computed(() => terminals.value.find((item) => item.defaultTerminal));

  /** 当前默认终端(供 id 口径回显: 停用终端也能显示名称与终端号) */
  const defaultTerminalPreset = computed<TerminalOptionItem | undefined>(() => {
    const current = currentDefault.value;
    if (!current) {
      return undefined;
    }
    return {
      defaultTerminal: current.defaultTerminal,
      enable: current.enable,
      id: current.id ?? undefined,
      name: current.name,
      storeNo: current.storeNo,
      terminalNo: current.terminalNo || '',
    };
  });

  /** 弹窗标题(带门店名后缀) */
  const modalTitle = computed(() =>
    storeName.value
      ? $t('payment.merchant.store.workbench.defaultTerminalTitleWithStore', { store: storeName.value })
      : $t('payment.merchant.store.workbench.defaultTerminalTitle'),
  );

  /**
   * 加载本店商户终端(按门店过滤, 一次取足; 门店终端量级远小于分页开销)
   */
  async function loadTerminals() {
    loading.value = true;
    try {
      const { data } = await TerminalDeviceApi.page({
        current: 1,
        size: 200,
        mchNo: mchNo.value,
        storeNo: storeNo.value,
      });
      terminals.value = data?.records || [];
      // 回显当前默认(停用的默认也照常回显, 选项带停用标记)
      const current = terminals.value.find((item) => item.defaultTerminal);
      selectedId.value = current?.id ? String(current.id) : undefined;
    } finally {
      loading.value = false;
    }
  }

  /**
   * 打开弹窗
   *
   * @param ctx 目标门店上下文(mchNo + storeNo + storeName)
   */
  async function show(ctx: { mchNo: string; storeName?: string; storeNo: string }) {
    mchNo.value = ctx.mchNo;
    storeNo.value = ctx.storeNo;
    storeName.value = ctx.storeName || '';
    terminals.value = [];
    selectedId.value = undefined;
    visible.value = true;
    await loadTerminals();
  }

  /**
   * 保存: 选中终端走设默认, 清空选择且有当前默认时走取消默认
   */
  async function handleOk() {
    if (!selectedId.value && !currentDefault.value) {
      visible.value = false;
      return;
    }
    confirmLoading.value = true;
    try {
      if (selectedId.value) {
        // 设为门店默认终端
        await TerminalDeviceApi.setDefault(selectedId.value);
        message.success($t('payment.merchant.store.workbench.defaultTerminalSetOk'));
      } else if (currentDefault.value?.id) {
        // 取消门店默认终端
        await TerminalDeviceApi.clearDefault(currentDefault.value.id);
        message.success($t('payment.merchant.store.workbench.defaultTerminalClearOk'));
      }
      visible.value = false;
      emit('ok');
    } finally {
      confirmLoading.value = false;
    }
  }

  defineExpose({ show });
</script>

<template>
  <a-modal
    v-model:open="visible"
    :title="modalTitle"
    :width="520"
    :confirm-loading="confirmLoading"
    :destroy-on-hidden="true"
    :mask-closable="false"
    @ok="handleOk"
  >
    <a-spin :spinning="loading">
      <!-- 说明行放 wrapper, 避免 antd 组件覆盖 Tailwind 间距 -->
      <div class="mb-3 text-xs text-muted-foreground">
        {{ $t('payment.merchant.store.workbench.defaultTerminalTip') }}
      </div>
      <a-alert
        v-if="terminals.length === 0"
        type="info"
        show-icon
        :message="$t('payment.merchant.store.workbench.defaultTerminalEmpty')"
      />
      <template v-else>
        <TerminalSelect
          v-model="selectedId"
          :include-disabled="true"
          :loader="terminalOptionLoader"
          :mch-no="mchNo"
          :preset="defaultTerminalPreset"
          :store-no="storeNo"
          :placeholder="$t('payment.merchant.store.workbench.defaultTerminalPlaceholder')"
          value-key="id"
          style="width: 100%"
        />
        <div class="mt-2 text-xs text-muted-foreground">
          {{ $t('payment.merchant.store.workbench.defaultTerminalClearTip') }}
        </div>
      </template>
    </a-spin>
  </a-modal>
</template>
