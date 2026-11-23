<script lang="ts" setup>
  import type { EntitySelectOption } from '@daxpay/ui-biz/components/entity-select';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { EntitySelect } from '@daxpay/ui-biz/components/entity-select';

  import { MchAppInfoApi } from '#/api/payment/merchant/mch-app-info.api';
  import { MchStoreInfoApi, type MchStoreInfoParam, type MchStoreInfoResult } from '#/api/payment/merchant/store.api';
  import { RegionCascader } from '#/components/region';
  import { FormEditType } from '#/enums/formEditType';
  import { useFormEdit } from '#/hooks/useFormEdit';
  import { useMessage } from '#/hooks/useMessage';

  const emit = defineEmits(['ok']);

  const { message, confirm } = useMessage();

  const formRef = ref();
  const mchNo = ref('');

  const { visible, confirmLoading, title, initFormEditType, handleCancel, formEditType, showable } = useFormEdit();

  const formState = ref<MchStoreInfoParam>({
    mchNo: '',
    storeName: '',
    status: 'enable',
    defaultStore: false,
  });

  // 编辑场景下记录原始状态, 用于检测"默认门店从启用变为停用"以触发二次确认
  const originalStatus = ref<string>('enable');

  // 默认支付应用下拉(指定商户的启用应用)
  const appOptions = ref<EntitySelectOption[]>([]);

  const statusOptions = computed(() => [
    { label: $t('payment.merchant.store.store.status.enable'), value: 'enable' },
    { label: $t('payment.merchant.store.store.status.disabled'), value: 'disabled' },
  ]);

  const formRules = computed(() => ({
    storeName: [{ required: true, message: $t('payment.merchant.store.store.validationStoreName') }],
    status: [{ required: true, message: $t('payment.merchant.store.store.validationStatus') }],
    // 默认门店必选
    defaultStore: [{ required: true, message: $t('payment.merchant.store.store.validationDefaultStore') }],
  }));

  /**
   * 加载应用下拉(指定商户的启用应用)
   */
  function loadAppOptions() {
    MchAppInfoApi.enableList(mchNo.value, true).then(({ data }) => {
      // label 保留「应用名 (应用号)」完整串供本地搜索; name/no 供下拉项与选中态双列展示
      appOptions.value = (data || [])
        .filter((item) => !!item.appId)
        .map((item) => ({
          label: item.appName || item.appId!,
          value: item.appId!,
          name: item.appName || item.appId!,
          no: item.appId!,
          // 默认应用灰签(复用商户应用模块既有词条, 不新增文案)
          tag: item.defaultApp ? $t('payment.merchant.app.app.defaultApp') : undefined,
        }));
    });
  }

  /**
   * 重置表单
   *
   * 顺带刷新应用下拉, 保证新增/编辑/查看三种打开方式都有可选项。
   */
  function resetForm() {
    formState.value = {
      mchNo: mchNo.value,
      storeName: '',
      status: 'enable',
      defaultStore: false,
      appId: undefined,
    };
    formRef.value?.resetFields();
    loadAppOptions();
  }

  /**
   * 打开新增弹窗
   */
  function show(no: string) {
    mchNo.value = no;
    initFormEditType(FormEditType.Add);
    resetForm();
  }

  /**
   * 加载详情数据并填充表单
   */
  async function fillForm(record: MchStoreInfoResult) {
    confirmLoading.value = true;
    try {
      const { data } = await MchStoreInfoApi.get(record.id!);
      const row = data || record;
      formState.value = {
        id: row.id!,
        mchNo: mchNo.value,
        storeName: row.storeName,
        contactPhone: row.contactPhone,
        logoUrl: row.logoUrl,
        facadeUrl: row.facadeUrl,
        interiorUrl: row.interiorUrl,
        regionCode: row.regionCode,
        address: row.address,
        longitude: row.longitude,
        latitude: row.latitude,
        status: row.status || 'enable',
        defaultStore: !!row.defaultStore,
        appId: row.appId,
        remark: row.remark,
      };
      // 记录原始状态, 用于 handleOk 检测停用默认门店
      originalStatus.value = row.status || 'enable';
    } finally {
      confirmLoading.value = false;
    }
  }

  /**
   * 打开编辑弹窗
   */
  async function showEdit(no: string, record: MchStoreInfoResult) {
    mchNo.value = no;
    initFormEditType(FormEditType.Edit);
    resetForm();
    await fillForm(record);
  }

  /**
   * 打开查看弹窗
   */
  async function showView(no: string, record: MchStoreInfoResult) {
    mchNo.value = no;
    initFormEditType(FormEditType.Show);
    resetForm();
    await fillForm(record);
  }

  /**
   * 保存
   *
   * 默认门店从启用变为停用时弹二次确认(与 MchAppInfoEdit 对齐):
   * 停用后未传 storeNo 的下单将因回落默认门店失败而阻断。
   */
  async function handleOk() {
    try {
      await formRef.value?.validate();
    } catch {
      // 校验失败：表单已显示错误提示
      return;
    }
    // 编辑场景: 默认门店从启用变停用, 弹二次确认警告
    if (
      formEditType.value === FormEditType.Edit &&
      formState.value.defaultStore &&
      originalStatus.value === 'enable' &&
      formState.value.status === 'disabled'
    ) {
      const ok = await new Promise<boolean>((resolve) => {
        confirm({
          content: $t('payment.merchant.store.store.confirmDisableDefault'),
          onOk: () => resolve(true),
          onCancel: () => resolve(false),
        });
      });
      if (!ok) {
        return;
      }
    }
    confirmLoading.value = true;
    try {
      const payload: MchStoreInfoParam = {
        ...formState.value,
        mchNo: mchNo.value,
        // 清空后提交空串表示清空门店默认应用(字段不传则保持原值, 避免误清)
        appId: formState.value.appId ?? '',
      };
      await (formEditType.value === FormEditType.Edit ? MchStoreInfoApi.update(payload) : MchStoreInfoApi.add(payload));
      message.success($t('common.operationSuccess'));
      handleCancel();
      emit('ok');
    } finally {
      confirmLoading.value = false;
    }
  }

  defineExpose({ show, showEdit, showView });
</script>

<template>
  <a-drawer
    v-model:open="visible"
    :title="title"
    :default-size="650"
    :destroy-on-hidden="true"
    :mask-closable="showable"
    :styles="{ footer: { textAlign: 'right' } }"
    @close="handleCancel"
  >
    <a-spin :spinning="confirmLoading">
      <a-form
        ref="formRef"
        :model="formState"
        :rules="formRules"
        :label-col="{ span: 6 }"
        :wrapper-col="{ span: 16 }"
        class="form-compact"
      >
        <!-- 门店名称 -->
        <a-form-item :label="$t('payment.merchant.store.store.field.storeName')" name="storeName">
          <a-input v-model:value="formState.storeName" :disabled="showable" :placeholder="$t('common.pleaseInput')" />
        </a-form-item>
        <!-- 状态 -->
        <a-form-item :label="$t('payment.merchant.store.store.field.status')" name="status">
          <a-select v-model:value="formState.status" :disabled="showable" :options="statusOptions" />
        </a-form-item>
        <!-- 默认门店(必选; 仅新增时显示, 编辑/查看走门店工作台「默认门店」卡) -->
        <a-form-item
          v-if="formEditType === FormEditType.Add"
          :label="$t('payment.merchant.store.store.defaultStore')"
          name="defaultStore"
        >
          <a-radio-group v-model:value="formState.defaultStore" button-style="solid" :disabled="showable">
            <a-radio-button :value="true">{{ $t('common.yes') }}</a-radio-button>
            <a-radio-button :value="false">{{ $t('common.no') }}</a-radio-button>
          </a-radio-group>
        </a-form-item>
        <!-- 默认支付应用(可空, 留空跟随商户默认应用; 仅新增时显示, 编辑/查看走门店工作台「默认应用」卡) -->
        <a-form-item
          v-if="formEditType === FormEditType.Add"
          :label="$t('payment.merchant.store.store.field.defaultApp')"
        >
          <EntitySelect
            v-model:value="formState.appId"
            :options="appOptions"
            :disabled="showable"
            :placeholder="$t('payment.merchant.store.store.defaultAppPlaceholder')"
            style="width: 100%"
          />
          <div class="mt-1 text-xs text-muted-foreground">
            {{ $t('payment.merchant.store.store.defaultAppTip') }}
          </div>
        </a-form-item>
        <!-- 联系人电话 -->
        <a-form-item :label="$t('payment.merchant.store.store.field.contactPhone')">
          <a-input
            v-model:value="formState.contactPhone"
            :disabled="showable"
            :placeholder="$t('common.pleaseInput')"
          />
        </a-form-item>
        <!-- 图片字段(门店LOGO/门头照/门店内景照)暂隐藏, 字段逻辑保留于 script -->
        <!-- 所在地区 -->
        <a-form-item :label="$t('payment.merchant.store.store.field.region')">
          <RegionCascader
            v-model="formState.regionCode"
            :level="3"
            :disabled="showable"
            :placeholder="$t('payment.merchant.store.store.regionPlaceholder')"
          />
        </a-form-item>
        <!-- 详细地址 -->
        <a-form-item :label="$t('payment.merchant.store.store.field.address')">
          <a-input v-model:value="formState.address" :disabled="showable" :placeholder="$t('common.pleaseInput')" />
        </a-form-item>
        <!-- 经度 -->
        <a-form-item :label="$t('payment.merchant.store.store.field.longitude')">
          <a-input-number
            v-model:value="formState.longitude"
            :precision="7"
            :step="0.0000001"
            :disabled="showable"
            :placeholder="$t('common.pleaseInput')"
            style="width: 100%"
          />
        </a-form-item>
        <!-- 纬度 -->
        <a-form-item :label="$t('payment.merchant.store.store.field.latitude')">
          <a-input-number
            v-model:value="formState.latitude"
            :precision="7"
            :step="0.0000001"
            :disabled="showable"
            :placeholder="$t('common.pleaseInput')"
            style="width: 100%"
          />
        </a-form-item>
        <!-- 备注 -->
        <a-form-item :label="$t('payment.merchant.store.store.field.remark')">
          <a-textarea
            v-model:value="formState.remark"
            :rows="2"
            :disabled="showable"
            :placeholder="$t('common.pleaseInput')"
          />
        </a-form-item>
      </a-form>
    </a-spin>

    <template #footer>
      <a-space>
        <a-button @click="handleCancel">{{ showable ? $t('common.close') : $t('common.cancel') }}</a-button>
        <a-button v-if="!showable" type="primary" :loading="confirmLoading" @click="handleOk">
          {{ $t('common.save') }}
        </a-button>
      </a-space>
    </template>
  </a-drawer>
</template>
