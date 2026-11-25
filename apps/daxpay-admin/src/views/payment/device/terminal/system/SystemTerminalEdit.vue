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

  // 保存成功回传本次新增终端的归属门店号(编辑不回传): 列表页据此判定新终端是否落在上下文锁定范围内
  const emit = defineEmits<{
    (e: 'ok', payload?: { storeNo?: string }): void;
  }>();

  const { message } = useMessage();
  const formRef = ref();
  const { visible, confirmLoading, title, initFormEditType, handleCancel, addable } = useFormEdit();

  const editTerminalNo = ref('');
  // 编辑态回显: 是否所属门店的默认终端(只读展示, 设置/取消默认入口在门店工作台)
  const editDefaultTerminal = ref(false);
  // 锁定的商户号(由列表页传入, 新增/编辑均使用此商户)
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

  /**
   * 打开新增(传入锁定商户号; 门店层上下文进入时带默认归属门店)
   */
  function showAdd(mchNo: string, storeNo?: string) {
    initFormEditType(FormEditType.Add);
    resetForm();
    lockedMchNo.value = mchNo;
    formState.value.mchNo = mchNo;
    if (storeNo) {
      formState.value.storeNo = storeNo;
    }
    visible.value = true;
  }

  /**
   * 打开编辑
   */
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

  /**
   * 保存
   */
  async function handleOk() {
    try {
      await formRef.value?.validate();
    } catch {
      return;
    }
    confirmLoading.value = true;
    try {
      const isAdd = addable.value;
      // 归属门店号须在关闭前取: 空=未分配
      const storeNo = formState.value.storeNo || undefined;
      await (isAdd ? TerminalDeviceApi.add(formState.value) : TerminalDeviceApi.update(formState.value));
      message.success($t('common.operationSuccess'));
      handleCancel();
      // 新增回传归属门店号, 编辑只通知刷新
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
          :mch-no="lockedMchNo"
          :placeholder="$t('payment.device.terminal.pleaseSelectStore')"
        />
      </a-form-item>
      <a-form-item :label="$t('payment.device.terminal.field.remark')" name="remark">
        <a-textarea v-model:value="formState.remark" :rows="3" :placeholder="$t('common.pleaseInput')" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>
