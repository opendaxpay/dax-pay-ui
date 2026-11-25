<script lang="ts" setup>
  import type { MerchantOptionItem } from '@daxpay/ui-biz/components/merchant-select';

  import { ref } from 'vue';

  import { $t } from '@vben/locales';

  import { AppSelect } from '@daxpay/ui-biz/components/app-select';
  import { MerchantSelect } from '@daxpay/ui-biz/components/merchant-select';
  import { StoreSelect } from '@daxpay/ui-biz/components/store-select';

  import { appOptionLoader } from '#/api/payment/merchant/mch-app-info.api';
  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { storeOptionLoader } from '#/api/payment/merchant/store.api';
  import { useMessage } from '#/hooks/useMessage';

  /**
   * 虚拟设备绑定商户弹窗(商户+应用+门店三件套, 无代理商)
   *
   * 绑定商户并可选关联应用与门店: 应用/门店空=未分配(该设备不参与播报)。
   */
  defineOptions({ name: 'DeviceBindMerchantModal' });

  const props = defineProps<{
    /** 设备台账 API(bindMerchant) */
    api: { bindMerchant: (data: any) => Promise<any> };
  }>();

  const emit = defineEmits(['ok']);

  const { message } = useMessage();

  const visible = ref(false);
  const confirmLoading = ref(false);
  const formRef = ref();

  // 调整模式: 设备已绑定商户时回填当前归属并锁定商户, 仅允许改应用/门店
  const boundMode = ref(false);

  // 待绑定设备 id
  const ids = ref<string[]>([]);

  const formState = ref<{ appId?: string; mchNo?: string; storeNo?: string }>({
    mchNo: undefined,
    appId: undefined,
    storeNo: undefined,
  });

  const formRules = {
    // 请选择商户
    mchNo: [{ required: true, message: $t('payment.device.virtual.bind.validationMchNo') }],
  };

  /**
   * 预填商户默认应用与默认门店(可空=未分配)
   *
   * 应用/门店改为远程搜索选择器, 选项按需加载; 这里仅取一次默认值用于预填,
   * 归属为强制维度, 不预填会绑完即静默(已有归属由 show 回填覆盖)。
   */
  async function prefillDefaults(mchNo?: string) {
    if (!mchNo) {
      return;
    }
    const [appResult, storeResult] = await Promise.all([
      appOptionLoader({ limit: 50, mchNo }),
      storeOptionLoader({ includeDisabled: false, limit: 50, mchNo }),
    ]);
    // 返回期间商户已被切换时不回填(防异步竞态串显)
    if (formState.value.mchNo !== mchNo) {
      return;
    }
    if (!formState.value.appId) {
      formState.value.appId = appResult.records.find((item) => item.defaultApp)?.appId;
    }
    if (!formState.value.storeNo) {
      formState.value.storeNo = storeResult.records.find(
        (item) => (item as { defaultStore?: boolean; storeNo?: string }).defaultStore,
      )?.storeNo;
    }
  }

  /**
   * 商户变更: 清空下级归属并预填该商户默认应用/默认门店(选项由选择器按商户自动级联)
   */
  function handleMchChange(item?: MerchantOptionItem) {
    const mchNo = item?.mchNo;
    // 换商户清空应用/门店(选择器随商户级联, 避免残留旧商户归属)
    formState.value.appId = undefined;
    formState.value.storeNo = undefined;
    prefillDefaults(mchNo);
  }

  /**
   * 打开绑定弹窗
   *
   * @param selectedIds 待绑定设备 id
   * @param current     当前归属(已绑定设备回填并锁定商户, 仅允许改应用/门店)
   */
  async function show(selectedIds: string[], current?: { appId?: string; mchNo?: string; storeNo?: string }) {
    ids.value = selectedIds;
    boundMode.value = !!current?.mchNo;
    // resetFields 须在赋值前调用, 否则会把回填的商户号重置回初始空值
    formRef.value?.resetFields();
    formState.value = { mchNo: current?.mchNo, appId: undefined, storeNo: undefined };
    visible.value = true;
    if (!current?.mchNo) {
      return;
    }
    // 预填默认应用/门店后再用已有归属覆盖, 故回填须待默认值就绪
    await prefillDefaults(current.mchNo);
    // 加载期间弹窗被切换到其他设备时丢弃本次回填(防异步竞态串显)
    if (formState.value.mchNo !== current.mchNo) {
      return;
    }
    formState.value.appId = current.appId;
    formState.value.storeNo = current.storeNo;
  }

  function handleCancel() {
    visible.value = false;
  }

  /**
   * 提交绑定: 应用/门店均可空(空=未分配, 该设备不参与播报)
   */
  async function handleOk() {
    try {
      await formRef.value?.validate();
    } catch {
      return;
    }
    confirmLoading.value = true;
    try {
      await props.api.bindMerchant({
        ids: ids.value,
        mchNo: formState.value.mchNo,
        appId: formState.value.appId,
        storeNo: formState.value.storeNo,
      });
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
    :title="boundMode ? $t('payment.device.virtual.actionAdjust') : $t('payment.device.virtual.bind.title')"
    :width="560"
    :confirm-loading="confirmLoading"
    :destroy-on-hidden="true"
    :mask-closable="false"
    @ok="handleOk"
    @cancel="handleCancel"
  >
    <a-spin :spinning="confirmLoading">
      <a-form ref="formRef" :model="formState" :rules="formRules" layout="vertical">
        <!-- 商户(调整模式锁定, 换商户须先解绑) -->
        <a-form-item
          :label="$t('payment.device.virtual.field.merchant')"
          name="mchNo"
          :extra="boundMode ? $t('payment.device.virtual.bind.mchLockedHint') : undefined"
        >
          <MerchantSelect
            v-model="formState.mchNo"
            :loader="merchantOptionLoader"
            :include-disabled="false"
            :placeholder="$t('common.pleaseSelect')"
            :disabled="boundMode"
            @change="handleMchChange"
          />
        </a-form-item>
        <!-- 应用(可空=未分配) -->
        <a-form-item :label="$t('payment.device.virtual.field.app')" name="appId">
          <AppSelect
            v-model="formState.appId"
            :disabled="!formState.mchNo"
            :loader="appOptionLoader"
            :mch-no="formState.mchNo"
            :placeholder="$t('payment.device.virtual.bind.appPlaceholder')"
          />
        </a-form-item>
        <!-- 门店(可空=未分配, 该设备不参与播报) -->
        <a-form-item :label="$t('payment.device.virtual.field.store')" name="storeNo">
          <StoreSelect
            v-model="formState.storeNo"
            :disabled="!formState.mchNo"
            :loader="storeOptionLoader"
            :mch-no="formState.mchNo"
            :placeholder="$t('payment.device.virtual.bind.storePlaceholder')"
          />
        </a-form-item>
      </a-form>
    </a-spin>
  </a-modal>
</template>
