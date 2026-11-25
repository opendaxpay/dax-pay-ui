<script lang="ts" setup>
  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { StoreSelect } from '@daxpay/ui-biz/components/store-select';

  import {
    TerminalDeviceApi,
    type TerminalDeviceParam,
    type TerminalDeviceResult,
  } from '#/api/payment/device/terminal.api';
  import { storeOptionLoader } from '#/api/payment/merchant/store.api';
  import { FormEditType } from '#/enums/formEditType';
  import { useFormEdit } from '#/hooks/useFormEdit';
  import { useMessage } from '#/hooks/useMessage';

  const emit = defineEmits<{
    /** 保存成功; 新增时回传归属门店号(供列表页按上下文判定可见性), 编辑不回传 */
    ok: [payload?: { storeNo?: string }];
  }>();

  const { message } = useMessage();
  const formRef = ref();
  const { visible, confirmLoading, title, initFormEditType, handleCancel, addable } = useFormEdit();

  const editTerminalNo = ref('');
  // 编辑态回显: 是否所属门店的默认终端(只读展示, 设置/取消默认入口在门店工作台)
  const editDefaultTerminal = ref(false);
  // 锁定的商户号(由列表页传入；后端仍强制 PaymentContext)
  const lockedMchNo = ref<string>('');

  const formState = ref<TerminalDeviceParam>({
    name: '',
    enable: true,
  });

  const formRules = computed(() => ({
    name: [{ required: true, message: $t('payment.device.terminal.validateName') }],
    enable: [{ required: true, message: $t('payment.device.terminal.validateEnable') }],
  }));

  function resetForm() {
    formState.value = { name: '', enable: true };
    editTerminalNo.value = '';
    editDefaultTerminal.value = false;
    formRef.value?.resetFields();
  }

  /** 打开新增 */
  function showAdd(mchNo: string) {
    initFormEditType(FormEditType.Add);
    resetForm();
    lockedMchNo.value = mchNo;
    formState.value.mchNo = mchNo;
    visible.value = true;
  }

  /** 打开编辑 */
  async function showEdit(record: TerminalDeviceResult) {
    initFormEditType(FormEditType.Edit);
    resetForm();
    confirmLoading.value = true;
    visible.value = true;
    try {
      const { data } = await TerminalDeviceApi.get(record.id!);
      const row = data || record;
      lockedMchNo.value = row.mchNo || '';
      formState.value = {
        id: row.id!,
        mchNo: row.mchNo,
        name: row.name,
        storeNo: row.storeNo,
        enable: row.enable ?? true,
        remark: row.remark,
      };
      editTerminalNo.value = row.terminalNo || '';
      editDefaultTerminal.value = !!row.defaultTerminal;
    } finally {
      confirmLoading.value = false;
    }
  }

  /** 保存 */
  async function handleOk() {
    try {
      await formRef.value?.validate();
    } catch {
      return;
    }
    confirmLoading.value = true;
    try {
      // 是否新增须在 handleCancel 之前取: handleCancel 会把表单类型重置为新增
      const isAdd = addable.value;
      // 归属门店号同样须在关闭前取(空=未分配)
      const storeNo = formState.value.storeNo || undefined;
      await (isAdd ? TerminalDeviceApi.add(formState.value) : TerminalDeviceApi.update(formState.value));
      message.success($t('common.operationSuccess'));
      handleCancel();
      // 新增回传归属门店号, 列表页按上下文判定可见性; 编辑既有终端改绑门店后从当前页签消失属正常, 不回传
      emit('ok', isAdd ? { storeNo } : undefined);
    } finally {
      confirmLoading.value = false;
    }
  }

  defineExpose({ showAdd, showEdit });
</script>

<template>
  <a-modal
    v-model:open="visible"
    :title="title"
    :confirm-loading="confirmLoading"
    :destroy-on-hidden="true"
    @ok="handleOk"
    @cancel="handleCancel"
  >
    <a-form ref="formRef" :model="formState" :rules="formRules" :label-col="{ span: 6 }" :wrapper-col="{ span: 16 }">
      <a-form-item v-if="!addable" :label="$t('payment.device.terminal.field.terminalNo')">
        <a-input :value="editTerminalNo" disabled />
      </a-form-item>
      <!-- 默认终端只读回显(设置/取消默认入口在门店工作台) -->
      <a-form-item v-if="!addable && editDefaultTerminal" :label="$t('payment.device.terminal.field.defaultTerminal')">
        <a-tag color="processing" class="!m-0">{{ $t('common.yes') }}</a-tag>
      </a-form-item>
      <a-form-item :label="$t('payment.device.terminal.field.name')" name="name">
        <a-input v-model:value="formState.name" :placeholder="$t('common.pleaseInput')" />
      </a-form-item>
      <a-form-item :label="$t('payment.device.terminal.field.enable')" name="enable">
        <a-radio-group v-model:value="formState.enable" button-style="solid">
          <a-radio-button :value="true">{{ $t('payment.device.terminal.enableYes') }}</a-radio-button>
          <a-radio-button :value="false">{{ $t('payment.device.terminal.enableNo') }}</a-radio-button>
        </a-radio-group>
      </a-form-item>
      <!-- 门店(可选), 位于启用之后 -->
      <a-form-item :label="$t('payment.device.terminal.field.store')" name="storeNo">
        <StoreSelect
          v-model="formState.storeNo"
          :loader="storeOptionLoader"
          :placeholder="$t('payment.device.terminal.pleaseSelectStore')"
        />
      </a-form-item>
      <a-form-item :label="$t('payment.device.terminal.field.remark')" name="remark">
        <a-textarea v-model:value="formState.remark" :rows="3" :placeholder="$t('common.pleaseInput')" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>
