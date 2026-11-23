<script lang="ts" setup>
  import type { MerchantOptionItem } from '@daxpay/ui-biz/components/merchant-select';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { EntitySelect, type EntitySelectOption } from '@daxpay/ui-biz/components/entity-select';
  import { MerchantSelect } from '@daxpay/ui-biz/components/merchant-select';

  import {
    DeviceQrCodeApi,
    type DeviceQrCodeBindMerchantParam,
  } from '#/api/payment/device/qrcode.api';
  import { MchAppInfoApi } from '#/api/payment/merchant/mch-app-info.api';
  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { MchStoreInfoApi } from '#/api/payment/merchant/store.api';
  import { useMessage } from '#/hooks/useMessage';

  const emit = defineEmits(['ok']);

  const { message } = useMessage();

  const visible = ref(false);
  const confirmLoading = ref(false);
  const formRef = ref();

  // 待绑定码牌 id
  const ids = ref<string[]>([]);
  // 换绑警示: 勾选中已绑定商户的牌数与原商户名(>0 时弹窗顶部警示覆盖语义)
  const bindWarn = ref<null | { boundCount: number; boundMchNames: string[] }>(null);
  // 应用下拉(随商户级联, 可空=支付走默认应用)
  const appOptions = ref<EntitySelectOption[]>([]);
  // 门店下拉(随商户级联, 可空)
  const storeOptions = ref<EntitySelectOption[]>([]);

  const formState = ref<{ appId?: string; mchNo?: string; storeNo?: string }>({
    mchNo: undefined,
    appId: undefined,
    storeNo: undefined,
  });

  const formRules = computed(() => ({
    mchNo: [{ required: true, message: $t('payment.device.qrcode.validateMchNo') }],
  }));

  /**
   * 按商户加载应用下拉
   */
  async function loadAppOptions(mchNo?: string) {
    appOptions.value = [];
    formState.value.appId = undefined;
    if (!mchNo) {
      return;
    }
    const { data } = await MchAppInfoApi.enableList(mchNo);
    appOptions.value = (data || []).map((item) => {
      const base = item.appName
        ? `${item.appName} (${item.appId})`
        : (item.appId as string);
      // 默认应用标注(灰签展示, label 保留原拼接形态供本地搜索)
      const tag = item.defaultApp ? $t('payment.device.qrcode.defaultApp') : undefined;
      return {
        label: tag ? `${base} [${tag}]` : base,
        name: item.appName || (item.appId as string),
        no: item.appId as string,
        tag,
        value: item.appId as string,
      };
    });
  }

  /**
   * 按商户加载门店下拉
   */
  async function loadStoreOptions(mchNo?: string) {
    storeOptions.value = [];
    formState.value.storeNo = undefined;
    if (!mchNo) {
      return;
    }
    const { data } = await MchStoreInfoApi.page({
      mchNo,
      current: 1,
      size: 200,
    });
    storeOptions.value = (data?.records || []).map((item) => ({
      label: item.storeName
        ? `${item.storeName} (${item.storeNo})`
        : (item.storeNo as string),
      name: item.storeName || (item.storeNo as string),
      no: item.storeNo as string,
      value: item.storeNo as string,
    }));
  }

  /**
   * 商户变更: 级联刷新应用与门店(载荷为选中项对象, 清空时无载荷)
   */
  function handleMchChange(item?: MerchantOptionItem) {
    loadAppOptions(item?.mchNo);
    loadStoreOptions(item?.mchNo);
  }

  /**
   * 打开绑定弹窗(可携带换绑警示: 勾选中含已绑定牌时展示覆盖语义)
   */
  async function show(
    selectedIds: string[],
    warn?: { boundCount: number; boundMchNames: string[] },
  ) {
    ids.value = selectedIds;
    bindWarn.value = warn && warn.boundCount > 0 ? warn : null;
    formState.value = { mchNo: undefined, appId: undefined, storeNo: undefined };
    appOptions.value = [];
    storeOptions.value = [];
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
      <!-- 换绑警示: 仅勾选中含已绑定牌时显示 -->
      <div v-if="bindWarn" class="mb-4">
        <a-alert type="warning" show-icon>
          <template #message>
            {{
              $t('payment.device.qrcode.rebindWarn', {
                count: bindWarn.boundCount,
                names: bindWarn.boundMchNames.join('、') || '-',
              })
            }}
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
        <a-form-item :label="$t('payment.device.qrcode.field.mchNo')" name="mchNo">
          <MerchantSelect
            v-model="formState.mchNo"
            :loader="merchantOptionLoader"
            :include-disabled="false"
            :placeholder="$t('payment.device.qrcode.pleaseSelectMch')"
            @change="handleMchChange"
          />
        </a-form-item>
        <a-form-item :label="$t('payment.device.qrcode.field.appId')" name="appId">
          <EntitySelect
            v-model:value="formState.appId"
            :options="appOptions"
            :placeholder="$t('payment.device.qrcode.pleaseSelectApp')"
            :disabled="!formState.mchNo"
            allow-clear
          />
        </a-form-item>
        <a-form-item :label="$t('payment.device.qrcode.field.store')" name="storeNo">
          <EntitySelect
            v-model:value="formState.storeNo"
            :options="storeOptions"
            :placeholder="$t('payment.device.qrcode.pleaseSelectStore')"
            :disabled="!formState.mchNo"
            allow-clear
          />
        </a-form-item>
      </a-form>
    </a-spin>
  </a-modal>
</template>
