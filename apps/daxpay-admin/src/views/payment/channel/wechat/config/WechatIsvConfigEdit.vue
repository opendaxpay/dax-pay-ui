<script lang="ts" setup>
  import { computed, nextTick, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { type WechatIsvKeyConfig, WechatPayConfigApi } from '#/api/payment/channel/wechat/pay-config.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { ProductEnum } from '#/enums/payment/productEnum';
  import { useFormEdit } from '#/hooks/useFormEdit';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { readFileAsText } from '#/utils/file';

  defineOptions({ name: 'WechatIsvConfigEdit' });

  const emit = defineEmits<{
    (e: 'saved'): void;
  }>();

  const { labelCol, wrapperCol, confirmLoading, visible, handleCancel, diffForm } = useFormEdit();

  const { message } = useMessage();
  const { hasPermission } = usePermission();

  const formRef = ref();
  const form = ref<WechatIsvKeyConfig>({} as WechatIsvKeyConfig);
  // 后端返回的原始数据(API V3 密钥为脱敏串), 用于 diffForm 比对与密钥是否已配置的判定
  const rawForm = ref<Record<string, any>>({});

  const canEdit = computed(() => hasPermission(PermCodes.Payment.Isv.MANAGE));

  const drawerTitle = $t('payment.channel.wechatManage.mchKeyTitle');

  // 校验规则: API V3 密钥未配置(原始回显值为空)时必填, 已配置(回显脱敏串非空)时可留空=保留原值
  const rules = computed(() => ({
    wxMchId: [{ required: true, message: $t('payment.channel.wechatIsv.validation.wxMchId') }],
    apiKeyV3: [{ required: !rawForm.value.apiKeyV3, message: $t('payment.channel.wechatIsv.validation.apiKeyV3') }],
    publicKey: [{ required: true, message: $t('payment.channel.wechatIsv.validation.publicKey') }],
    publicKeyId: [{ required: true, message: $t('payment.channel.wechatIsv.validation.publicKeyId') }],
    privateKey: [{ required: true, message: $t('payment.channel.wechatIsv.validation.privateKey') }],
    privateCert: [{ required: true, message: $t('payment.channel.wechatIsv.validation.privateCert') }],
    certSerialNo: [{ required: true, message: $t('payment.channel.wechatIsv.validation.certSerialNo') }],
  }));

  // API V3 密钥占位提示两态: 未配置用常规提示(apiKeyV3Placeholder), 已配置提示留空则保留原值(apiKeyV3KeepPlaceholder)
  const apiKeyV3Placeholder = computed(() =>
    rawForm.value.apiKeyV3
      ? $t('payment.channel.wechatIsv.apiKeyV3KeepPlaceholder')
      : $t('payment.channel.wechatIsv.apiKeyV3Placeholder'),
  );

  /** 打开抽屉并加载商户支付密钥配置（平台为唯一服务商，无需服务商号） */
  function init() {
    visible.value = true;
    resetForm();
    loadConfig();
  }

  function loadConfig() {
    confirmLoading.value = true;
    WechatPayConfigApi.findConfig(ProductEnum.WECHAT_ISV)
      .then(({ data }) => {
        rawForm.value = { ...data };
        form.value = {
          product: ProductEnum.WECHAT_ISV,
          ...data,
        } as WechatIsvKeyConfig;
      })
      .finally(() => {
        confirmLoading.value = false;
      });
  }

  function handleOk() {
    formRef.value
      ?.validate()
      .then(() => {
        confirmLoading.value = true;
        WechatPayConfigApi.saveConfig({
          ...form.value,
          ...diffForm(
            rawForm.value,
            form.value,
            'apiKeyV3',
            'privateKey',
            'privateCert',
            'publicKey',
            'publicKeyId',
            'certSerialNo',
          ),
          product: ProductEnum.WECHAT_ISV,
        })
          .then(() => {
            message.success($t('common.saveSuccess'));
            handleCancel();
            emit('saved');
          })
          .finally(() => {
            confirmLoading.value = false;
          });
      })
      .catch(() => {});
  }

  function handleUpload(info: { file: File }, fieldName: string) {
    const file = info.file;
    if (!file) return;
    readFileAsText(file).then((content) => {
      (form.value as Record<string, any>)[fieldName] = content;
      message.success($t('components.upload.uploadSuccess', { name: file.name }));
      formRef.value?.validateFields(fieldName);
    });
  }

  function resetForm() {
    nextTick(() => {
      formRef.value?.resetFields();
    });
  }

  defineExpose({ init });
</script>

<template>
  <a-drawer
    v-model:open="visible"
    :title="drawerTitle"
    size="large"
    :styles="{ footer: { textAlign: 'right' } }"
    :mask-closable="false"
    destroy-on-hidden
    @close="handleCancel"
  >
    <a-spin :spinning="confirmLoading">
      <a-form
        ref="formRef"
        :model="form"
        :rules="rules"
        :label-col="labelCol"
        :wrapper-col="wrapperCol"
        :validate-trigger="['blur', 'change']"
      >
        <a-divider orientation="left">{{ $t('payment.channel.wechatIsv.basicConfig') }}</a-divider>

        <a-form-item :label="$t('payment.channel.wechatIsv.wxMchId')" name="wxMchId">
          <a-input
            v-model:value="form.wxMchId"
            :disabled="!canEdit"
            :placeholder="$t('payment.channel.wechatIsv.wxMchIdPlaceholder')"
          />
        </a-form-item>

        <a-divider orientation="left">{{ $t('payment.channel.wechatIsv.apiKeyConfig') }}</a-divider>

        <a-form-item
          :label="$t('payment.channel.wechatIsv.apiKeyV3')"
          name="apiKeyV3"
          :tooltip="$t('payment.channel.wechatIsv.apiKeyV3Tooltip')"
        >
          <a-input v-model:value="form.apiKeyV3" :disabled="!canEdit" :placeholder="apiKeyV3Placeholder" />
        </a-form-item>

        <a-divider orientation="left">{{ $t('payment.channel.wechatIsv.certConfig') }}</a-divider>

        <a-form-item :label="$t('payment.channel.wechatIsv.privateCert')" name="privateCert">
          <a-upload
            v-if="!form.privateCert"
            :disabled="!canEdit"
            :multiple="false"
            :show-upload-list="false"
            accept=".pem"
            :before-upload="() => false"
            @change="(info: any) => handleUpload(info, 'privateCert')"
          >
            <a-button :disabled="!canEdit">
              <template #icon><IconifyIcon icon="ant-design:upload-outlined" class="text-lg" /></template>
              {{ $t('payment.channel.wechatIsv.uploadCert') }}
            </a-button>
          </a-upload>
          <a-input v-else value="apiclient_cert.pem" disabled>
            <template #suffix>
              <span v-if="canEdit" class="cursor-pointer text-gray-400" @click="form.privateCert = ''">
                <IconifyIcon icon="ant-design:close-circle-outlined" class="text-lg" />
              </span>
            </template>
          </a-input>
        </a-form-item>

        <a-form-item :label="$t('payment.channel.wechatIsv.privateKey')" name="privateKey">
          <a-upload
            v-if="!form.privateKey"
            :disabled="!canEdit"
            :multiple="false"
            :show-upload-list="false"
            accept=".pem"
            :before-upload="() => false"
            @change="(info: any) => handleUpload(info, 'privateKey')"
          >
            <a-button :disabled="!canEdit">
              <template #icon><IconifyIcon icon="ant-design:upload-outlined" class="text-lg" /></template>
              {{ $t('payment.channel.wechatIsv.uploadKey') }}
            </a-button>
          </a-upload>
          <a-input v-else value="apiclient_key.pem" disabled>
            <template #suffix>
              <span v-if="canEdit" class="cursor-pointer text-gray-400" @click="form.privateKey = ''">
                <IconifyIcon icon="ant-design:close-circle-outlined" class="text-lg" />
              </span>
            </template>
          </a-input>
        </a-form-item>

        <a-form-item :label="$t('payment.channel.wechatIsv.certSerialNo')" name="certSerialNo">
          <a-input
            v-model:value="form.certSerialNo"
            :disabled="!canEdit"
            :placeholder="$t('payment.channel.wechatIsv.certSerialNoPlaceholder')"
          />
        </a-form-item>

        <a-form-item :label="$t('payment.channel.wechatIsv.publicKey')" name="publicKey">
          <a-upload
            v-if="!form.publicKey"
            :disabled="!canEdit"
            :multiple="false"
            :show-upload-list="false"
            accept=".pem"
            :before-upload="() => false"
            @change="(info: any) => handleUpload(info, 'publicKey')"
          >
            <a-button :disabled="!canEdit">
              <template #icon><IconifyIcon icon="ant-design:upload-outlined" class="text-lg" /></template>
              {{ $t('payment.channel.wechatIsv.uploadPublicKey') }}
            </a-button>
          </a-upload>
          <a-input v-else value="pub_key.pem" disabled>
            <template #suffix>
              <span v-if="canEdit" class="cursor-pointer text-gray-400" @click="form.publicKey = ''">
                <IconifyIcon icon="ant-design:close-circle-outlined" class="text-lg" />
              </span>
            </template>
          </a-input>
        </a-form-item>

        <a-form-item :label="$t('payment.channel.wechatIsv.publicKeyId')" name="publicKeyId">
          <a-input
            v-model:value="form.publicKeyId"
            :disabled="!canEdit"
            :placeholder="$t('payment.channel.wechatIsv.publicKeyIdPlaceholder')"
          />
        </a-form-item>

        <!-- API域名(留空走官方域名) -->
        <a-form-item :label="$t('payment.channel.wechatIsv.apiHostUrl')" name="apiHostUrl">
          <a-input
            v-model:value="form.apiHostUrl"
            :disabled="!canEdit"
            :placeholder="$t('payment.channel.wechatIsv.apiHostUrlPlaceholder')"
            allow-clear
          />
        </a-form-item>
      </a-form>
    </a-spin>

    <template #footer>
      <a-space>
        <a-button @click="handleCancel">{{ $t('common.cancel') }}</a-button>
        <a-button v-if="canEdit" type="primary" :loading="confirmLoading" @click="handleOk">
          {{ $t('common.save') }}
        </a-button>
      </a-space>
    </template>
  </a-drawer>
</template>
