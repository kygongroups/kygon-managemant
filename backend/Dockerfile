FROM node:22-alpine AS frontend-build
WORKDIR /web
COPY . /ctx
RUN mkdir -p /frontend-dist && \
    if [ -f /ctx/frontend/package.json ]; then \
      cp -r /ctx/frontend/* /web/ && \
      npm ci && \
      npm run build && \
      cp -r /web/dist/* /frontend-dist/; \
    fi

FROM maven:3.9.9-eclipse-temurin-21 AS backend-build
WORKDIR /app
COPY . /ctx
COPY --from=frontend-build /frontend-dist /frontend-dist
RUN if [ -f /ctx/backend/pom.xml ]; then \
      cp /ctx/backend/pom.xml ./pom.xml && cp -r /ctx/backend/src ./src; \
    elif [ -f /ctx/pom.xml ]; then \
      cp /ctx/pom.xml ./pom.xml && cp -r /ctx/src ./src; \
    else \
      echo "ERROR: pom.xml not found in build context" && ls -la /ctx && exit 1; \
    fi && \
    mkdir -p ./src/main/resources/static && \
    if [ -f /frontend-dist/index.html ]; then cp -r /frontend-dist/* ./src/main/resources/static/; fi && \
    rm -rf /ctx /frontend-dist && \
    mvn -B clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S kygon && adduser -S kygon -G kygon
RUN mkdir -p /app/kygon-storage && chown -R kygon:kygon /app/kygon-storage
USER kygon
COPY --from=backend-build /app/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "java -XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0 -Djava.security.egd=file:/dev/./urandom -Dserver.port=${PORT:-8080} -Dspring.profiles.active=${SPRING_PROFILES_ACTIVE:-prod} -jar app.jar"]

