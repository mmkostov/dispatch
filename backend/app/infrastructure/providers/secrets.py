import base64
import hashlib
import json
from pathlib import Path
from typing import Protocol

from cryptography.fernet import Fernet

from app.core.config import settings


class SecretProvider(Protocol):
    def get_secret(self, name: str) -> str | None: ...
    def set_secret(self, name: str, value: str) -> str: ...
    def delete_secret(self, name: str) -> None: ...


class LocalEncryptedSecretProvider:
    """Encrypted local secret store for development/tests. Never stores plaintext."""

    def __init__(self, vault_path: str, master_secret: str) -> None:
        self._path = Path(vault_path)
        self._path.parent.mkdir(parents=True, exist_ok=True)
        digest = hashlib.sha256(master_secret.encode("utf-8")).digest()
        self._fernet = Fernet(base64.urlsafe_b64encode(digest))

    def _read_all(self) -> dict[str, str]:
        if not self._path.exists():
            return {}
        try:
            return json.loads(self._path.read_text(encoding="utf-8"))
        except Exception:
            return {}

    def _write_all(self, data: dict[str, str]) -> None:
        self._path.write_text(json.dumps(data), encoding="utf-8")

    def get_secret(self, name: str) -> str | None:
        store = self._read_all()
        token = store.get(name)
        if not token:
            return None
        return self._fernet.decrypt(token.encode("utf-8")).decode("utf-8")

    def set_secret(self, name: str, value: str) -> str:
        store = self._read_all()
        store[name] = self._fernet.encrypt(value.encode("utf-8")).decode("utf-8")
        self._write_all(store)
        return name

    def delete_secret(self, name: str) -> None:
        store = self._read_all()
        if name in store:
            del store[name]
            self._write_all(store)


class AzureKeyVaultSecretProvider:
    def __init__(self, vault_url: str) -> None:
        self._vault_url = vault_url

    def _client(self):
        from azure.identity import DefaultAzureCredential
        from azure.keyvault.secrets import SecretClient

        return SecretClient(vault_url=self._vault_url, credential=DefaultAzureCredential())

    def get_secret(self, name: str) -> str | None:
        from azure.core.exceptions import ResourceNotFoundError

        with self._client() as client:
            try:
                return client.get_secret(name).value
            except ResourceNotFoundError:
                return None

    def set_secret(self, name: str, value: str) -> str:
        with self._client() as client:
            client.set_secret(name, value)
        return name

    def delete_secret(self, name: str) -> None:
        with self._client() as client:
            client.begin_delete_secret(name).result()


def get_secret_provider() -> SecretProvider:
    if settings.DISPATCH_PROVIDER_MODE == "azure" and settings.AZURE_KEYVAULT_URL:
        return AzureKeyVaultSecretProvider(settings.AZURE_KEYVAULT_URL)
    return LocalEncryptedSecretProvider(
        vault_path=str(Path(settings.LOCAL_STORAGE_PATH) / ".secrets.enc.json"),
        master_secret=settings.SECRET_KEY,
    )
