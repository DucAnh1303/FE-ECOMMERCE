// Jenkinsfile cho Frontend ShopDA (React 18 + Vite 6)
// Job: fe_shopDA trên http://localhost:9090/ (Pipeline from SCM, repo FE-ECOMMERCE, nhánh master)
// Pipeline: môi trường → npm ci → vite build → lưu artifact dist/ → deploy container nginx (shopda-fe)
//
// Bản build gọi API bằng đường dẫn tương đối (/api, /ws). Container shopda-fe (nginx) phục vụ dist/
// và reverse proxy /api, /ws tới Gateway → trình duyệt chỉ gọi cùng origin, không dính CORS.

pipeline {
    agent any

    options {
        timestamps()
        timeout(time: 20, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '10', artifactNumToKeepStr: '5'))
        disableConcurrentBuilds()
    }

    parameters {
        booleanParam(name: 'DEPLOY', defaultValue: true,
                     description: 'Build image nginx và chạy (thay) container shopda-fe')
        string(name: 'FE_PORT', defaultValue: '3000',
               description: 'Port trên máy host để mở FE: http://localhost:<FE_PORT>')
        string(name: 'GATEWAY_UPSTREAM', defaultValue: 'host.docker.internal:8080',
               description: 'host:port của Gateway nhìn từ trong container (mặc định gateway chạy trên máy host)')
        string(name: 'VITE_GATEWAY_URL', defaultValue: 'http://localhost:8080',
               description: 'Chỉ dùng để HIỂN THỊ trong thông báo lỗi. Request thật đi qua /api cùng origin.')
    }

    environment {
        // Jenkins chạy qua launchd nên PATH có thể thiếu thư mục của node/npm/docker
        PATH = "/opt/homebrew/bin:/usr/local/bin:${env.PATH}"
        // Cache npm riêng trong workspace để không đụng tới ~/.npm của user
        npm_config_cache = "${env.WORKSPACE}/.npm-cache"
        CI = 'true'
        IMAGE = 'shopda-fe'
        CONTAINER = 'shopda-fe'
        // Đưa tham số ra biến môi trường tường minh cho các bước sh. Ở lần chạy đầu sau khi thêm
        // tham số mới, Jenkins chưa export chúng thành env → nếu không gán ở đây $FE_PORT sẽ rỗng.
        FE_PORT = "${params.FE_PORT ?: '3000'}"
        GATEWAY_UPSTREAM = "${params.GATEWAY_UPSTREAM ?: 'host.docker.internal:8080'}"
    }

    stages {
        stage('Môi trường') {
            steps {
                sh '''
                    echo "Node: $(node --version)"
                    echo "npm : $(npm --version)"
                '''
            }
        }

        stage('Cài dependency') {
            steps {
                sh 'npm ci --no-audit --no-fund'
            }
        }

        stage('Build') {
            steps {
                // VITE_API_BASE_URL để trống → gọi /api cùng origin (nginx proxy). Biến môi trường
                // ưu tiên hơn file .env nên giá trị lỡ đặt trong .env cũng bị ghi đè.
                withEnv(["VITE_GATEWAY_URL=${params.VITE_GATEWAY_URL}", 'VITE_API_BASE_URL=']) {
                    sh 'npm run build'
                }
            }
        }

        stage('Lưu artifact') {
            steps {
                archiveArtifacts artifacts: 'dist/**', fingerprint: true
            }
        }

        stage('Deploy (nginx)') {
            when { expression { params.DEPLOY != false } }
            steps {
                sh '''
                    set -e
                    : "${FE_PORT:?❌ FE_PORT rỗng}"
                    : "${GATEWAY_UPSTREAM:?❌ GATEWAY_UPSTREAM rỗng}"
                    docker info >/dev/null 2>&1 || { echo "❌ Docker Desktop chưa chạy"; exit 1; }

                    docker build -t "$IMAGE:$BUILD_NUMBER" -t "$IMAGE:latest" .

                    # Port phải trống, hoặc đang thuộc chính container shopda-fe cũ
                    owner=$(docker ps --filter "publish=$FE_PORT" --format '{{.Names}}' | head -n1)
                    if [ -z "$owner" ] && nc -z -G 2 127.0.0.1 "$FE_PORT" >/dev/null 2>&1; then
                        echo "❌ Port $FE_PORT đang bị process khác chiếm:"; lsof -nP -iTCP:"$FE_PORT" -sTCP:LISTEN || true
                        exit 1
                    fi
                    if [ -n "$owner" ] && [ "$owner" != "$CONTAINER" ]; then
                        echo "❌ Port $FE_PORT đang bị container '$owner' dùng"; exit 1
                    fi

                    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
                    docker run -d --name "$CONTAINER" --restart unless-stopped \
                        -p "$FE_PORT:80" \
                        --add-host=host.docker.internal:host-gateway \
                        -e GATEWAY_UPSTREAM="$GATEWAY_UPSTREAM" \
                        "$IMAGE:$BUILD_NUMBER"
                '''
            }
        }

        stage('Smoke test') {
            when { expression { params.DEPLOY != false } }
            steps {
                sh '''
                    set -e
                    base="http://localhost:$FE_PORT"
                    curl -fsS -o /dev/null --retry 15 --retry-connrefused --retry-delay 1 "$base/" \
                        && echo "✅ FE      $base/"

                    # /api qua nginx → gateway: phải ra JSON từ backend, không phải HTML
                    ctype=$(curl -s -o /dev/null -w '%{content_type}' "$base/api/v1/product")
                    code=$(curl -s -o /dev/null -w '%{http_code}' "$base/api/v1/product")
                    case "$ctype" in
                        application/json*) echo "✅ API     $base/api/v1/product → $code $ctype" ;;
                        *) echo "❌ API     $base/api/v1/product → $code '$ctype' (gateway/product đã chạy chưa? job ShopDA/all)"
                           docker logs --tail 20 "$CONTAINER"; exit 1 ;;
                    esac

                    ws=$(curl -s -m 5 -o /dev/null -w '%{http_code}' "$base/ws/notice" \
                        -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' \
                        -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' || true)
                    if [ "$ws" = "101" ]; then
                        echo "✅ WS      $base/ws/notice → 101"
                    else
                        echo "❌ WS      $base/ws/notice → $ws (notice/gateway đã chạy chưa?)"
                        docker logs --tail 20 "$CONTAINER"; exit 1
                    fi
                '''
            }
        }
    }

    post {
        success {
            script {
                if (params.DEPLOY != false) {
                    echo "FE đang chạy: http://localhost:${env.FE_PORT}/ (container ${env.CONTAINER})"
                } else {
                    echo "Build FE thành công. Tải dist/ trong mục Artifacts của build #${env.BUILD_NUMBER}."
                }
            }
        }
        failure {
            echo 'Build/deploy FE thất bại, xem log ở các stage phía trên.'
        }
    }
}
