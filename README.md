# CalSnap

Дневник питания для Android с русским интерфейсом. Текущая версия 0.6.11.

- Дневная цель и прогресс по калориям, белкам, жирам и углеводам.
- Личный каталог продуктов и рецептов, избранное и повтор блюд.
- Сканирование EAN и UPC, локальный поиск и запрос к Open Food Facts.
- Импорт таблицы пищевой ценности из ответа ChatGPT через копирование текста.

## Сборка

Понадобятся Python 3.11 или новее с пакетом cryptography и Node.js для тестов, JDK 17 или 21, Android SDK Platform 35 и Build Tools 35.0.0 с заданным ANDROID_HOME. Выполните в корне проекта в отдельном виртуальном окружении Python.

```sh
python -m pip install -r requirements.txt
platform="$ANDROID_HOME/platforms/android-35/android.jar"
mkdir -p build/native build/dex
javac --release 8 -cp "$platform" -d build/native auth/SignInAttempt.java auth/AuthWorker.java auth/ReturnPage.java auth/native/*.java
"$ANDROID_HOME/build-tools/35.0.0/d8" --min-api 26 --lib "$platform" --output build/dex build/native/app/calsnap/auth/*.class
cp build/dex/classes.dex android-preview/classes2.dex
cd android-preview
python compose.py
python build.py
python verify.py
```

Результат — файл `android-preview/CalSnap-0.6.11.apk` с идентификатором `app.calsnap.community`. Минимальная версия Android — 8.0. Сборка экспериментальная. Скрипт compose.py объединяет интерфейс и модуль профиля из stage2. Скрипт build.py формирует манифест, DEX и подписанный APK без Android Studio. Проверка структуры и подписи не заменяет тест на телефоне.

При первой сборке создаются локальные файлы `.signing.pem` и `signer.der`. Для следующих обновлений сохраните их в защищённом месте. Закрытый ключ хранится без парольного шифрования. Не передавайте его другим людям и не добавляйте в Git. Самостоятельная сборка устанавливается отдельно от первоначальной тестовой версии и не получает доступ к её данным.

## Проверки

После сборки из папки android-preview выполните

```sh
node --check full.js
node barcode-test.cjs
node label-test.cjs
cd ../stage2
node test.cjs
```

Дополнительные браузерные сценарии расположены в android-preview в файлах *.ts. Они рассчитаны на изолированный браузерный контекст. Сценарий запускается как асинхронная функция после подстановки HTML_SOURCE. Для запуска всех сценариев см. browser-tests.cjs.

## Данные

Дневник и профиль хранятся на устройстве. После очистки данных приложения они могут быть потеряны. Изображения для сканирования штрихкода обрабатываются локально. При поиске отсутствующего в локальной базе кода приложение передаёт штрихкод и технические данные запроса в [Open Food Facts](https://world.openfoodfacts.org/data). Данные каталога распространяются по ODbL 1.0.

Импорт этикетки работает вручную. Пользователь сам отправляет выбранную фотографию и запрос в ChatGPT и вставляет ответ в CalSnap. В профиле доступен экспериментальный вход через системный браузер. Экран проверяет разрешение использовать план. Автоматической отправки фото и запросов к моделям пока нет. [Подробности](auth/README.md). Перед сохранением проверьте значения по упаковке.

## Лицензия

Код CalSnap распространяется по [лицензии MIT](LICENSE).
