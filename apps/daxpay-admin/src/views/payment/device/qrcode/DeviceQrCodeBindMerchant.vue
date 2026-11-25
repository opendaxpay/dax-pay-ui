<script lang="ts" setup>
  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { AppSelect } from '@daxpay/ui-biz/components/app-select';
  import { MerchantSelect } from '@daxpay/ui-biz/components/merchant-select';
  import { StoreSelect } from '@daxpay/ui-biz/components/store-select';

  import { DeviceQrCodeApi, type DeviceQrCodeBindMerchantParam } from '#/api/payment/device/qrcode.api';
  import { appOptionLoader } from '#/api/payment/merchant/mch-app-info.api';
  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { storeOptionLoader } from '#/api/payment/merchant/store.api';
  import { useMessage } from '#/hooks/useMessage';

  const emit = defineEmits(['ok']);

  const { message } = useMessage();

  const visible = ref(false);
  const confirmLoading = ref(false);
  const formRef = ref();

  // 待绑定码牌 id
  const ids = ref<string[]>([]);
  // 换绑警示: 勾选中已绑定商户的牌数(>0 时弹窗顶部警示覆盖语义)
  const bindWarn = ref<null | { boundCount: number }>(null);

  const formState = ref<{ appId?: string; mchNo?: string; storeNo?: string }>({
    mchNo: undefined,
    appId: undefined,
    storeNo: undefined,
  });

  const formRules = computed(() => ({
    mchNo: [{ required: true, message: $t('payment.device.qrcode.validateMchNo') }],
  }));

  /**
   * 商户变更: 清空下级归属(应用/门店选项由选择器按商户自动级联)
   */
  function handleMchChange() {
    // 换商户清空应用/门店(选择器随商户级联, 避免残留旧商户归属)
    formState.value.appId = undefined;
    formState.value.storeNo = undefined;
  }

  /**
   * 打开绑定弹窗(可携带换绑警示: 勾选中含已绑定牌时展示覆盖语义)
   */
  async function show(selectedIds: string[], warn?: { boundCount: number }) {
    ids.value = selectedIds;
    bindWarn.value = warn && warn.boundCount > 0 ? warn : null;
    formState.value = { mchNo: undefined, appId: undefined, storeNo: undefined };
    formRef.value?.resetFields();
    visible.value = true;
  }

  /**
   * 关闭弹窗
   */
  function handleCancel() {
    visible.value = false;
  }

  /**
   * 提交绑定: appId/storeNo 均可空(支付时 resolve 默认应用/默认门店)
   */
  async function handleOk() {
    try {
      await formRef.value?.validate();
    } catch {
      return;
    }
    confirmLoading.value = true;
    try {
      const payload: DeviceQrCodeBindMerchantParam = {
        ids: ids.value,
        mchNo: formState.value.mchNo!,
        // 可选应用; 空则落库 null, 支付走默认应用
        appId: formState.value.appId,
        // 可选门店; 空则落库 null
        storeNo: formState.value.storeNo,
      };
      await DeviceQrCodeApi.bindMerchant(payload);
      message.success($t('common.operationSuccess'));
      handleCancel();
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
    :title="$t('payment.device.qrcode.bindMerchant')"
    :width="640"
    :confirm-loading="confirmLoading"
    :destroy-on-hidden="true"
    :mask-closable="false"
    @ok="handleOk"
    @cancel="handleCancel"
  >
    <a-spin :spinning="confirmLoading">
      <!-- 换绑警示: 仅勾选中含已绑定牌时显示(不列原商户名, 商户多时列表会撑爆警示条) -->
      <div v-if="bindWarn" class="mb-4">
        <a-alert type="warning" show-icon>
          <template #message>
            {{ $t('payment.device.qrcode.rebindWarn', { count: bindWarn.boundCount }) }}
          </template>
        </a-alert>
      </div>
      <a-form
        ref="formRef"
        :model="formState"
        :rules="formRules"
        :label-col="{ span: 6 }"
        :wrapper-col="{ span: 16 }"
        class="form-compact"
      >
        <a-form-item :label="$t('payment.device.qrcode.field.merchant')" name="mchNo">
          <MerchantSelect
            v-model="formState.mchNo"
            :loader="merchantOptionLoader"
            :include-disabled="false"
            :placeholder="$t('payment.device.qrcode.pleaseSelectMch')"
            @change="handleMchChange"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.device.qrcode.field.app')" name="appId">
          <AppSelect
            v-model="formState.appId"
            :disabled="!formState.mchNo"
            :loader="appOptionLoader"
            :mch-no="formState.mchNo"
            :placeholder="$t('payment.device.qrcode.pleaseSelectApp')"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.device.qrcode.field.store')" name="storeNo">
          <StoreSelect
            v-model="formState.storeNo"
            :disabled="!formState.mchNo"
            :loader="storeOptionLoader"
            :mch-no="formState.mchNo"
            :placeholder="$t('payment.device.qrcode.pleaseSelectStore')"
          />
        </a-form-item>
      </a-form>
    </a-spin>
  </a-modal>
</template>
