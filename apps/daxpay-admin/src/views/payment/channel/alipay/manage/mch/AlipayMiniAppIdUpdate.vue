<script lang="ts" setup>
  import { ref } from 'vue';

  import { $t } from '@vben/locales';

  import { AlipayIsvChannelMerchantApi } from '#/api/payment/channel/alipay/channel-merchant.api';
  import { useMessage } from '#/hooks/useMessage';

  defineOptions({ name: 'AlipayMiniAppIdUpdate' });

  const emit = defineEmits<{
    (e: 'success'): void;
  }>();

  const { message } = useMessage();

  const visible = ref(false);
  const saving = ref(false);
  const channelMchNo = ref('');
  const formState = ref<{ miniAppId?: string }>({ miniAppId: '' });

  /**
   * 打开弹窗
   * @param no 通道商户号
   * @param current 当前小程序应用ID(为空表示未配置, 回落服务商应用默认值)
   */
  function open(no: string, current?: string) {
    channelMchNo.value = no;
    formState.value = { miniAppId: current || '' };
    visible.value = true;
  }

  /** 保存: 留空即清除本行覆盖值, 由后端回落到服务商应用默认小程序应用ID */
  function handleOk() {
    const value = formState.value.miniAppId?.trim();
    saving.value = true;
    AlipayIsvChannelMerchantApi.updateMiniAppId({
      channelMchNo: channelMchNo.value,
      miniAppId: value || undefined,
    })
      .then(() => {
        message.success($t('payment.channel.alipayManage.miniAppIdUpdateSuccess'));
        emit('success');
        visible.value = false;
      })
      .finally(() => {
        saving.value = false;
      });
  }

  defineExpose({ open });
</script>

<template>
  <a-modal
    v-model:open="visible"
    :title="$t('payment.channel.alipayManage.miniAppIdUpdateTitle')"
    :width="480"
    :confirm-loading="saving"
    :destroy-on-hidden="true"
    :mask-closable="false"
    @ok="handleOk"
  >
    <a-form :model="formState" :label-col="{ span: 6 }" :wrapper-col="{ span: 16 }">
      <a-form-item :label="$t('payment.channel.alipayManage.miniAppId')">
        <a-input
          v-model:value="formState.miniAppId"
          :placeholder="$t('payment.channel.alipayManage.miniAppIdUpdatePlaceholder')"
          allow-clear
        />
      </a-form-item>
    </a-form>
  </a-modal>
</template>
